import type { Priority, Task, TaskStatus } from '../types';

export const PRIORITY_WEIGHT: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function formatDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO(now: Date = new Date()): string {
  return formatDateISO(now);
}

export function getTomorrowISO(now: Date = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  return formatDateISO(d);
}

export function getOffsetDateISO(days: number, now: Date = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  return formatDateISO(d);
}

export function isUnfinishedStatus(status: TaskStatus): boolean {
  return status === 'todo' || status === 'in_progress';
}

export function parseTaskDeadline(task: Pick<Task, 'due_date' | 'deadline_time'>): Date {
  const [y, m, d] = task.due_date.split('-').map(Number);
  const [hh, mm] = task.deadline_time.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

export function isTaskOverdue(
  task: Pick<Task, 'due_date' | 'deadline_time' | 'status'>,
  now: Date = new Date()
): boolean {
  if (!isUnfinishedStatus(task.status)) return false;
  return parseTaskDeadline(task).getTime() < now.getTime();
}

export function getTodayTasks(tasks: Task[], todayISO: string = getTodayISO()): Task[] {
  return tasks
    .filter((t) => t.due_date === todayISO)
    .sort((a, b) => {
      const pDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (pDiff !== 0) return pDiff;
      return a.deadline_time.localeCompare(b.deadline_time);
    });
}

export function getPendingOverdueTasks(
  tasks: Task[],
  todayISO: string = getTodayISO()
): Task[] {
  return tasks
    .filter((t) => isUnfinishedStatus(t.status) && t.due_date < todayISO)
    .sort((a, b) => {
      if (a.due_date !== b.due_date) return a.due_date.localeCompare(b.due_date);
      const pDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (pDiff !== 0) return pDiff;
      return a.deadline_time.localeCompare(b.deadline_time);
    });
}

export function shouldTriggerExtensionWarning(extensionCount: number): boolean {
  return extensionCount >= 3;
}

export function computeReminderDates(
  task: Task,
  now: Date = new Date(),
  _maxCount = 24
): Date[] {
  if (!isUnfinishedStatus(task.status)) {
    return [];
  }

  const deadline = parseTaskDeadline(task);
  if (deadline.getTime() <= now.getTime()) {
    return [];
  }

  const results: Date[] = [];
  if (task.reminder_interval_minutes > 0) {
    const reminderMs = deadline.getTime() - task.reminder_interval_minutes * 60 * 1000;
    if (reminderMs > now.getTime()) {
      results.push(new Date(reminderMs));
    }
  }

  // Always schedule at the deadline itself too (so dismissing the early reminder still notifies at deadline).
  results.push(deadline);
  return results;
}
