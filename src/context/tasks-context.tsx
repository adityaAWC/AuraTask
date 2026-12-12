import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/context/auth-context';
import {
  clearPairCode,
  pollIncomingLaptopTasks,
  sendReminderToLaptop,
  syncTasksToLaptop,
} from '@/services/laptopSync';
import {
  ACTION_DONE,
  getNotificationsModule,
  notificationService,
} from '@/services/notificationService';
import { taskService } from '@/services/taskService';
import { voiceService } from '@/services/voiceService';
import { CreateTaskInput, Task, TaskStatus, UpdateTaskInput } from '@/types';
import { triggerLightHaptic, triggerMediumHaptic, triggerSuccessHaptic } from '@/utils/haptics';
import {
  computeReminderDates,
  getTodayISO,
  isUnfinishedStatus,
} from '@/utils/task-rules';

type TasksContextValue = {
  tasks: Task[];
  isLoading: boolean;
  activeReminder: Task | null;
  pendingWakeCommand: string | null;
  setPendingWakeCommand: (cmd: string | null) => void;
  editingTask: Task | null;
  setEditingTask: (task: Task | null) => void;
  dismissActiveReminder: () => void;
  triggerTestReminder: () => void;
  refreshTasks: () => Promise<void>;
  createTask: (input: CreateTaskInput) => Promise<Task>;
  updateTask: (id: string, updates: UpdateTaskInput) => Promise<void>;
  setTaskStatus: (id: string, status: TaskStatus) => Promise<void>;
  extendTask: (
    id: string,
    nextDueDate: string,
    nextDeadlineTime?: string
  ) => Promise<Task | null>;
  splitTaskIntoSubtasks: (
    originalId: string,
    subtaskTitles: string[],
    dueDate: string,
    deadlineTime: string
  ) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  resetSampleTasks: () => Promise<void>;
};

const TasksContext = createContext<TasksContextValue | null>(null);

export function TasksProvider({ children }: { children: ReactNode }) {
  const { voiceRemindersEnabled } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeReminder, setActiveReminder] = useState<Task | null>(null);
  const [pendingWakeCommand, setPendingWakeCommand] = useState<string | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const firedSlotsRef = useRef<Set<string>>(new Set());
  const tasksRef = useRef<Task[]>([]);

  useEffect(() => {
    tasksRef.current = tasks;
    if (!isLoading) {
      void syncTasksToLaptop(tasks);
    }
  }, [isLoading, tasks]);

  const fireReminder = useCallback(
    (task: Task) => {
      setActiveReminder(task);
      void triggerMediumHaptic();
      // Mirror the reminder to the paired laptop (does nothing if no laptop is paired)
      void sendReminderToLaptop(task);
      if (voiceRemindersEnabled) {
        void voiceService.speakReminder(task);
      }
      if (Platform.OS === 'web') {
        notificationService.showWebNotification(task);
      }
    },
    [voiceRemindersEnabled]
  );

  const dismissActiveReminder = useCallback(() => {
    voiceService.stop();
    setActiveReminder(null);
  }, []);

  const triggerTestReminder = useCallback(() => {
    const sample =
      tasks.find((t) => isUnfinishedStatus(t.status)) ?? {
        id: 'test-reminder',
        title: 'Test Voice & Reminder Alert',
        priority: 'high' as const,
        due_date: getTodayISO(),
        deadline_time: '15:00',
        reminder_interval_minutes: 15,
        status: 'todo' as const,
        extension_count: 0,
        original_due_date: getTodayISO(),
        last_reminded_at: null,
        completed_at: null,
        created_at: new Date().toISOString(),
      };
    fireReminder(sample);
    void notificationService.scheduleTestNotification();
  }, [fireReminder, tasks]);

  const refreshTasks = useCallback(async () => {
    const loaded = await taskService.listAll();
    setTasks(loaded);
  }, []);

  // Initial SQLite migration + load + rebuild scheduled reminders
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        await taskService.init();
        const loaded = await taskService.listAll();
        if (!active) return;
        setTasks(loaded);
        await notificationService.rebuildAllReminders(loaded);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  // Foreground reminder ticker (works reliably on Web, Expo Go, iOS & Android)
  useEffect(() => {
    const checkDueReminders = () => {
      const now = new Date();
      const windowStart = new Date(now.getTime() - 35_000);

      for (const task of tasksRef.current) {
        if (!isUnfinishedStatus(task.status) || task.reminder_interval_minutes <= 0) {
          continue;
        }
        const dates = computeReminderDates(task, windowStart, 4);
        for (const dt of dates) {
          if (dt.getTime() <= now.getTime() && dt.getTime() >= windowStart.getTime()) {
            const slotKey = `${task.id}-${Math.floor(dt.getTime() / 60_000)}`;
            if (!firedSlotsRef.current.has(slotKey)) {
              firedSlotsRef.current.add(slotKey);
              fireReminder(task);
              void taskService.update(task.id, {
                last_reminded_at: now.toISOString(),
              });
              return;
            }
          }
        }
      }
    };

    checkDueReminders();
    const interval = setInterval(checkDueReminders, 5_000);
    return () => clearInterval(interval);
  }, [fireReminder]);

  // Listen to foreground notifications + Done action responses (including cold launch)
  useEffect(() => {
    const Notifications = getNotificationsModule();
    if (!Notifications) return;

    const handleNotificationResponse = (
      response: NonNullable<
        Awaited<ReturnType<typeof Notifications.getLastNotificationResponseAsync>>
      >
    ) => {
      const taskId = response.notification.request.content.data?.taskId;
      if (typeof taskId !== 'string') return;

      if (response.actionIdentifier === ACTION_DONE) {
        voiceService.stop();
        setActiveReminder(null);
        void taskService.setStatus(taskId, 'done').then(async (updated) => {
          await notificationService.cancelTaskReminders(taskId);
          if (updated) {
            setTasks((prev) =>
              prev.map((t) => (t.id === taskId ? updated : t))
            );
          }
        });
      } else {
        void taskService.getById(taskId).then((task) => {
          if (task && isUnfinishedStatus(task.status)) {
            fireReminder(task);
          }
        });
      }
    };

    void Notifications.getLastNotificationResponseAsync?.().then((response) => {
      if (response) {
        handleNotificationResponse(response);
      }
    });

    const receivedSub = Notifications.addNotificationReceivedListener(
      (notification) => {
        const taskId = notification.request.content.data?.taskId;
        if (typeof taskId !== 'string') return;
        const slotKey = `${taskId}-${Math.floor(Date.now() / 60_000)}`;
        if (firedSlotsRef.current.has(slotKey)) return;

        void taskService.getById(taskId).then((task) => {
          if (task && isUnfinishedStatus(task.status)) {
            firedSlotsRef.current.add(slotKey);
            fireReminder(task);
          }
        });
      }
    );

    const responseSub = Notifications.addNotificationResponseReceivedListener(
      handleNotificationResponse
    );

    return () => {
      receivedSub.remove();
      responseSub.remove();
    };
  }, [fireReminder]);

  const createTask = async (input: CreateTaskInput): Promise<Task> => {
    const created = await taskService.create(input);
    setTasks((prev) => [created, ...prev]);
    await notificationService.rescheduleTaskReminders(created);
    void triggerSuccessHaptic();
    return created;
  };

  // Poll laptop-to-phone inbox for tasks created on the paired webpage
  const seenLaptopIdsRef = useRef<Set<string>>(new Set());
  const lastLaptopPollRef = useRef<number>(Math.floor(Date.now() / 1000) - 60);

  useEffect(() => {
    let active = true;
    const syncFromLaptop = async () => {
      const incoming = await pollIncomingLaptopTasks(lastLaptopPollRef.current);
      if (!active || incoming.length === 0) return;

      for (const item of incoming) {
        if (seenLaptopIdsRef.current.has(item.id)) continue;
        seenLaptopIdsRef.current.add(item.id);
        if (item.time >= lastLaptopPollRef.current) {
          lastLaptopPollRef.current = item.time;
        }
        if (item.type === 'create_task') {
          const dueDate = item.due_date && item.due_date >= getTodayISO() ? item.due_date : getTodayISO();
          const created = await taskService.create({
            title: item.title,
            priority: item.priority,
            due_date: dueDate,
            deadline_time: item.deadline_time,
            reminder_interval_minutes: item.reminder_interval_minutes,
          });
          if (!active) return;
          setTasks((prev) => [created, ...prev]);
          await notificationService.rescheduleTaskReminders(created);
        } else if (item.type === 'update_task') {
          const updated = await taskService.update(item.taskId, {
            ...(item.title ? { title: item.title } : {}),
            ...(item.priority ? { priority: item.priority } : {}),
            ...(item.due_date ? { due_date: item.due_date } : {}),
            ...(item.deadline_time ? { deadline_time: item.deadline_time } : {}),
            ...(item.reminder_interval_minutes !== undefined
              ? { reminder_interval_minutes: item.reminder_interval_minutes }
              : {}),
            ...(item.status ? { status: item.status } : {}),
          });
          if (!active || !updated) continue;
          setTasks((prev) => prev.map((t) => (t.id === item.taskId ? updated : t)));
          await notificationService.rescheduleTaskReminders(updated);
        } else if (item.type === 'delete_task') {
          await taskService.remove(item.taskId);
          await notificationService.cancelTaskReminders(item.taskId);
          if (!active) return;
          setTasks((prev) => prev.filter((t) => t.id !== item.taskId));
        } else if (item.type === 'unpair') {
          await clearPairCode();
        }
      }
    };

    void syncFromLaptop();
    const timer = setInterval(() => {
      void syncFromLaptop();
    }, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const updateTask = async (id: string, updates: UpdateTaskInput) => {
    const updated = await taskService.update(id, updates);
    if (!updated) return;
    setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
    await notificationService.rescheduleTaskReminders(updated);
    void triggerSuccessHaptic();
  };

  const setTaskStatus = async (id: string, status: TaskStatus) => {
    const current = tasks.find((t) => t.id === id);
    if (current?.status === 'done') return;

    const updated = await taskService.setStatus(id, status);
    if (!updated) return;
    setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));

    if (status === 'done' || status === 'dropped') {
      if (activeReminder?.id === id) {
        voiceService.stop();
        setActiveReminder(null);
      }
      await notificationService.cancelTaskReminders(id);
    } else {
      await notificationService.rescheduleTaskReminders(updated);
    }

    if (status === 'done') {
      void triggerSuccessHaptic();
    } else {
      void triggerLightHaptic();
    }
  };

  const extendTask = async (
    id: string,
    nextDueDate: string,
    nextDeadlineTime?: string
  ): Promise<Task | null> => {
    const current = tasks.find((t) => t.id === id);
    if (current?.status === 'done') return current;

    const updated = await taskService.extend(id, nextDueDate, nextDeadlineTime);
    if (!updated) return null;
    setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
    await notificationService.rescheduleTaskReminders(updated);
    void triggerLightHaptic();
    return updated;
  };

  const splitTaskIntoSubtasks = async (
    originalId: string,
    subtaskTitles: string[],
    dueDate: string,
    deadlineTime: string
  ) => {
    const original = await taskService.getById(originalId);
    if (!original) return;

    const createdList: Task[] = [];
    for (const rawTitle of subtaskTitles) {
      const trimmed = rawTitle.trim();
      if (!trimmed) continue;
      const created = await taskService.create({
        title: trimmed,
        priority: original.priority,
        due_date: dueDate,
        deadline_time: deadlineTime,
        reminder_interval_minutes: original.reminder_interval_minutes,
      });
      await notificationService.rescheduleTaskReminders(created);
      createdList.push(created);
    }

    const droppedOriginal = await taskService.setStatus(originalId, 'dropped');
    await notificationService.cancelTaskReminders(originalId);

    setTasks((prev) => [
      ...createdList,
      ...prev.map((t) =>
        t.id === originalId && droppedOriginal ? droppedOriginal : t
      ),
    ]);
    void triggerSuccessHaptic();
  };

  const deleteTask = async (id: string) => {
    if (activeReminder?.id === id) {
      voiceService.stop();
      setActiveReminder(null);
    }
    await taskService.remove(id);
    await notificationService.cancelTaskReminders(id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    void triggerLightHaptic();
  };

  const resetSampleTasks = async () => {
    const samples = await taskService.resetToSamples();
    setTasks(samples);
    await notificationService.rebuildAllReminders(samples);
    void triggerLightHaptic();
  };

  return (
    <TasksContext.Provider
      value={{
        tasks,
        isLoading,
        activeReminder,
        pendingWakeCommand,
        setPendingWakeCommand,
        editingTask,
        setEditingTask,
        dismissActiveReminder,
        triggerTestReminder,
        refreshTasks,
        createTask,
        updateTask,
        setTaskStatus,
        extendTask,
        splitTaskIntoSubtasks,
        deleteTask,
        resetSampleTasks,
      }}>
      {children}
    </TasksContext.Provider>
  );
}

export function useTasks() {
  const ctx = useContext(TasksContext);
  if (!ctx) {
    throw new Error('useTasks must be used inside TasksProvider');
  }
  return ctx;
}