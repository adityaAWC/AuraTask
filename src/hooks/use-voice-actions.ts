import { useCallback } from 'react';

import { useAuth } from '@/context/auth-context';
import { useTasks } from '@/context/tasks-context';
import { aiService } from '@/services/aiService';
import { notificationService } from '@/services/notificationService';
import { Priority, Task } from '@/types';
import {
    getPendingOverdueTasks,
    getTodayISO,
    getTodayTasks,
    isUnfinishedStatus,
} from '@/utils/task-rules';

export type VoiceHistory = { sender: 'user' | 'assistant'; text: string }[];

export type VoiceResult = {
    text: string;
    task?: Task;
    needsNotificationPermission?: boolean;
    autoListen?: boolean;
};

// Shared across screens so "mark it done" works whichever screen you spoke on
let lastReferencedTaskId: string | null = null;

export function rememberTask(id: string) {
    lastReferencedTaskId = id;
}

export function useVoiceActions() {
    const { user } = useAuth();
    const { tasks, createTask, updateTask, setTaskStatus, extendTask, deleteTask } = useTasks();
    const firstName = user?.name?.trim().split(' ')[0] || 'there';

    const findMatchingTask = useCallback(
        (query: string, useLastTask?: boolean): Task | undefined => {
            if (useLastTask && lastReferencedTaskId) {
                const remembered = tasks.find((t) => t.id === lastReferencedTaskId);
                if (remembered) return remembered;
            }
            const q = query.toLowerCase().trim();
            const unfinished = tasks.filter((t) => isUnfinishedStatus(t.status));
            if (!q) return unfinished[0];
            return (
                unfinished.find((t) => t.title.toLowerCase().includes(q)) ??
                tasks.find((t) => t.title.toLowerCase().includes(q))
            );
        },
        [tasks]
    );

    const runCommand = useCallback(
        async (transcript: string, history: VoiceHistory = []): Promise<VoiceResult> => {
            const { command: cmd, aiReply } = await aiService.interpretVoiceCommand(
                transcript,
                tasks,
                new Date(),
                history
            );

            switch (cmd.type) {
                case 'greeting': {
                    const todayList = getTodayTasks(tasks, getTodayISO());
                    const remaining = todayList.filter((t) => isUnfinishedStatus(t.status)).length;
                    const overdue = getPendingOverdueTasks(tasks, getTodayISO()).length;
                    const text =
                        remaining === 0 && overdue === 0
                            ? `Hey ${firstName}! Your schedule is clear right now. What would you like to plan?`
                            : `Hey ${firstName}! You have ${remaining} task${remaining === 1 ? '' : 's'} left today${overdue > 0 ? ` and ${overdue} overdue` : ''
                            }. What's on your mind?`;
                    return { text, autoListen: true };
                }

                case 'create': {
                    const created = await createTask({
                        title: cmd.title,
                        due_date: cmd.due_date,
                        deadline_time: cmd.deadline_time,
                        priority: cmd.priority,
                        reminder_interval_minutes: cmd.reminder_interval_minutes,
                    });
                    lastReferencedTaskId = created.id;
                    const reminderText =
                        created.reminder_interval_minutes > 0
                            ? `reminder before ${created.reminder_interval_minutes} min`
                            : 'no reminder';
                    const granted = await notificationService.hasPermission();
                    return {
                        text: `All set, ${firstName}! Scheduled "${created.title}" for ${created.due_date} at ${created.deadline_time} (${created.priority} priority, ${reminderText}).`,
                        task: created,
                        needsNotificationPermission: !granted,
                    };
                }

                case 'update': {
                    const match = findMatchingTask(cmd.query, cmd.useLastTask);
                    if (!match) {
                        return { text: `I couldn't find a task matching "${cmd.query}" to update.` };
                    }
                    if (match.status === 'done') {
                        return { text: `"${match.title}" is already Done and cannot be modified.` };
                    }

                    const updates: {
                        title?: string;
                        priority?: Priority;
                        due_date?: string;
                        deadline_time?: string;
                        reminder_interval_minutes?: number;
                    } = {};
                    if (cmd.newTitle) updates.title = cmd.newTitle;
                    if (cmd.priority) updates.priority = cmd.priority;
                    if (cmd.due_date) updates.due_date = cmd.due_date;
                    if (cmd.deadline_time) updates.deadline_time = cmd.deadline_time;
                    if (cmd.reminder_interval_minutes !== undefined) {
                        updates.reminder_interval_minutes = cmd.reminder_interval_minutes;
                    }

                    if (Object.keys(updates).length === 0) {
                        return {
                            text: `Tell me what to update on "${match.title}" — e.g., priority, time, date, or new name.`,
                        };
                    }

                    await updateTask(match.id, updates);
                    lastReferencedTaskId = match.id;
                    const details = [
                        updates.priority ? `${updates.priority} priority` : null,
                        updates.due_date ?? null,
                        updates.deadline_time ?? null,
                        updates.reminder_interval_minutes !== undefined
                            ? `reminder every ${updates.reminder_interval_minutes}m`
                            : null,
                    ]
                        .filter(Boolean)
                        .join(', ');
                    return { text: `Updated "${updates.title ?? match.title}" (${details}).` };
                }

                case 'done': {
                    const match = findMatchingTask(cmd.query, cmd.useLastTask);
                    if (!match) {
                        return { text: `I couldn't find an active task matching "${cmd.query}".` };
                    }
                    await setTaskStatus(match.id, 'done');
                    return {
                        text: `Nice work, ${firstName}! Marked "${match.title}" as Done and cancelled its reminders.`,
                    };
                }

                case 'extend': {
                    const match = findMatchingTask(cmd.query, cmd.useLastTask);
                    if (!match) {
                        return { text: `I couldn't find a task matching "${cmd.query}" to extend.` };
                    }
                    await extendTask(match.id, cmd.due_date, cmd.deadline_time);
                    return {
                        text: `Extended "${match.title}" to ${cmd.due_date}${cmd.deadline_time ? ` at ${cmd.deadline_time}` : ''
                            }.`,
                    };
                }

                case 'drop': {
                    const match = findMatchingTask(cmd.query, cmd.useLastTask);
                    if (!match) {
                        return { text: `I couldn't find a task matching "${cmd.query}".` };
                    }
                    await deleteTask(match.id);
                    return { text: `Removed "${match.title}" from your tasks.` };
                }

                case 'list_today': {
                    const todayList = getTodayTasks(tasks, getTodayISO());
                    if (todayList.length === 0) {
                        return { text: `You have no tasks scheduled for today, ${firstName}.` };
                    }
                    const completed = todayList.filter((t) => t.status === 'done');
                    const remaining = todayList.filter((t) => isUnfinishedStatus(t.status));
                    const remainingText =
                        remaining.length > 0
                            ? remaining.map((t) => `${t.title} (${t.deadline_time})`).join(', ')
                            : 'None';
                    const completedText =
                        completed.length > 0 ? completed.map((t) => t.title).join(', ') : 'None';
                    return {
                        text: `Today's summary:\n• Remaining (${remaining.length}): ${remainingText}\n• Completed (${completed.length}): ${completedText}`,
                    };
                }

                case 'list_pending': {
                    const pendingList = getPendingOverdueTasks(tasks, getTodayISO());
                    if (pendingList.length === 0) {
                        return { text: 'You have no overdue tasks!' };
                    }
                    return {
                        text: `You have ${pendingList.length} overdue tasks: ${pendingList
                            .map((t) => t.title)
                            .join(', ')}.`,
                    };
                }

                default:
                    return {
                        text:
                            aiReply ||
                            'Try saying: "Add task buy groceries" or "What are my tasks today?".',
                    };
            }
        },
        [createTask, deleteTask, extendTask, findMatchingTask, firstName, setTaskStatus, tasks, updateTask]
    );

    return { runCommand };
}