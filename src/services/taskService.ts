import { openTasksDatabase, SQLiteDb } from '@/services/sqlite-client';
import { CreateTaskInput, Task, TaskStatus, UpdateTaskInput } from '@/types';
import {
  getOffsetDateISO,
  getPendingOverdueTasks,
  getTodayISO,
  getTodayTasks,
  getTomorrowISO,
} from '@/utils/task-rules';

const DB_NAME = 'todo_reminder_v1.db';
const WEB_STORAGE_KEY = 'todo_reminder_tasks_sqlite_fallback_v1';
const SEEDED_KEY = 'todo_reminder_seeded_v1';

type TaskRow = {
  id: string;
  title: string;
  notes: string | null;
  priority: 'high' | 'medium' | 'low';
  due_date: string;
  deadline_time: string;
  reminder_interval_minutes: number;
  status: 'todo' | 'in_progress' | 'done' | 'dropped';
  extension_count: number;
  original_due_date: string;
  last_reminded_at: string | null;
  completed_at: string | null;
  created_at: string;
};

let initialized = false;
let memoryTasksFallback: Task[] | null = null;

async function getDb(): Promise<SQLiteDb | null> {
  return openTasksDatabase(DB_NAME);
}

function rowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes ?? undefined,
    priority: row.priority,
    due_date: row.due_date,
    deadline_time: row.deadline_time,
    reminder_interval_minutes: row.reminder_interval_minutes,
    status: row.status,
    extension_count: row.extension_count,
    original_due_date: row.original_due_date,
    last_reminded_at: row.last_reminded_at,
    completed_at: row.completed_at,
    created_at: row.created_at,
  };
}

function getWebTasks(): Task[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(WEB_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Task[]) : [];
    }
  } catch {
    // Ignore storage errors
  }
  return memoryTasksFallback ?? [];
}

function setWebTasks(tasks: Task[]): void {
  memoryTasksFallback = tasks;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(WEB_STORAGE_KEY, JSON.stringify(tasks));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function buildSampleTasks(): Task[] {
  const now = new Date();
  const today = getTodayISO(now);
  const yesterday = getOffsetDateISO(-1, now);
  const tomorrow = getTomorrowISO(now);
  const created = now.toISOString();

  return [
    {
      id: 'sample-1',
      title: 'Finalize Q2 product roadmap slides',
      notes: 'Include mobile onboarding metrics and priority milestones.',
      priority: 'high',
      due_date: today,
      deadline_time: '18:00',
      reminder_interval_minutes: 15,
      status: 'in_progress',
      extension_count: 0,
      original_due_date: today,
      last_reminded_at: null,
      completed_at: null,
      created_at: created,
    },
    {
      id: 'sample-2',
      title: '15-minute afternoon walk & hydrate',
      notes: 'Step away from the screen and stretch.',
      priority: 'low',
      due_date: today,
      deadline_time: '16:30',
      reminder_interval_minutes: 5,
      status: 'todo',
      extension_count: 0,
      original_due_date: today,
      last_reminded_at: null,
      completed_at: null,
      created_at: created,
    },
    {
      id: 'sample-3',
      title: 'Review design system pull request',
      priority: 'medium',
      due_date: today,
      deadline_time: '12:00',
      reminder_interval_minutes: 30,
      status: 'done',
      extension_count: 0,
      original_due_date: today,
      last_reminded_at: null,
      completed_at: created,
      created_at: created,
    },
    {
      id: 'sample-4',
      title: 'Submit monthly expense report',
      notes: 'Attach travel and software receipts.',
      priority: 'high',
      due_date: yesterday,
      deadline_time: '17:00',
      reminder_interval_minutes: 30,
      status: 'todo',
      extension_count: 2,
      original_due_date: getOffsetDateISO(-3, now),
      last_reminded_at: null,
      completed_at: null,
      created_at: created,
    },
    {
      id: 'sample-5',
      title: 'Pay monthly cloud hosting invoice',
      priority: 'medium',
      due_date: tomorrow,
      deadline_time: '11:00',
      reminder_interval_minutes: 60,
      status: 'todo',
      extension_count: 0,
      original_due_date: tomorrow,
      last_reminded_at: null,
      completed_at: null,
      created_at: created,
    },
  ];
}

export const taskService = {
  async init(): Promise<void> {
    if (initialized) return;

    const db = await getDb();
    if (!db) {
      const seeded =
        typeof localStorage !== 'undefined' && localStorage.getItem(SEEDED_KEY) === 'true';
      if (!seeded) {
        setWebTasks([]);
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(SEEDED_KEY, 'true');
        }
      } else {
        const existing = getWebTasks();
        const cleaned = existing.filter((t) => !t.id.startsWith('sample-'));
        if (cleaned.length !== existing.length) {
          setWebTasks(cleaned);
        }
      }
      initialized = true;
      return;
    }

    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        notes TEXT,
        priority TEXT NOT NULL DEFAULT 'medium',
        due_date TEXT NOT NULL,
        deadline_time TEXT NOT NULL,
        reminder_interval_minutes INTEGER NOT NULL DEFAULT 15,
        status TEXT NOT NULL DEFAULT 'todo',
        extension_count INTEGER NOT NULL DEFAULT 0,
        original_due_date TEXT NOT NULL,
        last_reminded_at TEXT,
        completed_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `);

    const seededRow = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM app_meta WHERE key = ?',
      [SEEDED_KEY]
    );

    if (!seededRow) {
      await db.runAsync(
        'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)',
        [SEEDED_KEY, 'true']
      );
    } else {
      await db.runAsync("DELETE FROM tasks WHERE id LIKE 'sample-%'");
    }

    initialized = true;
  },

  async listAll(): Promise<Task[]> {
    await this.init();
    const db = await getDb();
    if (!db) {
      return getWebTasks();
    }
    const rows = await db.getAllAsync<TaskRow>(
      'SELECT * FROM tasks ORDER BY due_date ASC, deadline_time ASC'
    );
    return rows.map(rowToTask);
  },

  async listToday(todayISO: string = getTodayISO()): Promise<Task[]> {
    const all = await this.listAll();
    return getTodayTasks(all, todayISO);
  },

  async listPendingOverdue(todayISO: string = getTodayISO()): Promise<Task[]> {
    const all = await this.listAll();
    return getPendingOverdueTasks(all, todayISO);
  },

  async getById(id: string): Promise<Task | null> {
    await this.init();
    const db = await getDb();
    if (!db) {
      return getWebTasks().find((t) => t.id === id) ?? null;
    }
    const row = await db.getFirstAsync<TaskRow>(
      'SELECT * FROM tasks WHERE id = ?',
      [id]
    );
    return row ? rowToTask(row) : null;
  },

  async create(input: CreateTaskInput): Promise<Task> {
    await this.init();
    const task: Task = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: input.title.trim(),
      notes: input.notes?.trim() || undefined,
      priority: input.priority,
      due_date: input.due_date,
      deadline_time: input.deadline_time,
      reminder_interval_minutes: input.reminder_interval_minutes,
      status: 'todo',
      extension_count: 0,
      original_due_date: input.due_date,
      last_reminded_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
    };

    const db = await getDb();
    if (!db) {
      const current = getWebTasks();
      setWebTasks([task, ...current]);
      return task;
    }

    await db.runAsync(
      `INSERT INTO tasks (
        id, title, notes, priority, due_date, deadline_time,
        reminder_interval_minutes, status, extension_count,
        original_due_date, last_reminded_at, completed_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        task.id,
        task.title,
        task.notes ?? null,
        task.priority,
        task.due_date,
        task.deadline_time,
        task.reminder_interval_minutes,
        task.status,
        task.extension_count,
        task.original_due_date,
        task.last_reminded_at,
        task.completed_at,
        task.created_at,
      ]
    );
    return task;
  },

  async update(id: string, updates: UpdateTaskInput): Promise<Task | null> {
    await this.init();
    const existing = await this.getById(id);
    if (!existing) return null;

    const next: Task = {
      ...existing,
      ...updates,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      notes:
        updates.notes !== undefined
          ? updates.notes.trim() || undefined
          : existing.notes,
    };

    const db = await getDb();
    if (!db) {
      const current = getWebTasks();
      setWebTasks(current.map((t) => (t.id === id ? next : t)));
      return next;
    }

    await db.runAsync(
      `UPDATE tasks SET
        title = ?, notes = ?, priority = ?, due_date = ?, deadline_time = ?,
        reminder_interval_minutes = ?, status = ?, extension_count = ?,
        original_due_date = ?, last_reminded_at = ?, completed_at = ?
      WHERE id = ?`,
      [
        next.title,
        next.notes ?? null,
        next.priority,
        next.due_date,
        next.deadline_time,
        next.reminder_interval_minutes,
        next.status,
        next.extension_count,
        next.original_due_date,
        next.last_reminded_at,
        next.completed_at,
        id,
      ]
    );
    return next;
  },

  async setStatus(id: string, status: TaskStatus): Promise<Task | null> {
    const existing = await this.getById(id);
    if (!existing) return null;
    if (existing.status === 'done') {
      return existing;
    }
    const completedAt = status === 'done' ? new Date().toISOString() : null;
    return this.update(id, { status, completed_at: completedAt });
  },

  async extend(
    id: string,
    nextDueDate: string,
    nextDeadlineTime?: string
  ): Promise<Task | null> {
    const existing = await this.getById(id);
    if (!existing) return null;
    if (existing.status === 'done') {
      return existing;
    }

    return this.update(id, {
      due_date: nextDueDate,
      deadline_time: nextDeadlineTime ?? existing.deadline_time,
      extension_count: existing.extension_count + 1,
      status: 'todo',
      completed_at: null,
    });
  },

  async remove(id: string): Promise<void> {
    await this.init();
    const db = await getDb();
    if (!db) {
      setWebTasks(getWebTasks().filter((t) => t.id !== id));
      return;
    }
    await db.runAsync('DELETE FROM tasks WHERE id = ?', [id]);
  },

  async resetToSamples(): Promise<Task[]> {
    await this.init();
    const samples = buildSampleTasks();
    const db = await getDb();
    if (!db) {
      setWebTasks(samples);
      return samples;
    }

    await db.runAsync('DELETE FROM tasks');
    for (const task of samples) {
      await db.runAsync(
        `INSERT INTO tasks (
          id, title, notes, priority, due_date, deadline_time,
          reminder_interval_minutes, status, extension_count,
          original_due_date, last_reminded_at, completed_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          task.id,
          task.title,
          task.notes ?? null,
          task.priority,
          task.due_date,
          task.deadline_time,
          task.reminder_interval_minutes,
          task.status,
          task.extension_count,
          task.original_due_date,
          task.last_reminded_at,
          task.completed_at,
          task.created_at,
        ]
      );
    }
    return samples;
  },

  async importTasks(incoming: Task[]): Promise<number> {
    let imported = 0;
    for (const t of incoming) {
      if (!t || typeof t.title !== 'string' || !t.title.trim()) continue;
      await this.create({
        title: t.title.trim(),
        notes: t.notes,
        priority: t.priority ?? 'medium',
        due_date: t.due_date,
        deadline_time: t.deadline_time ?? '15:00',
        reminder_interval_minutes: t.reminder_interval_minutes ?? 0,
      });
      imported++;
    }
    return imported;
  },
};
