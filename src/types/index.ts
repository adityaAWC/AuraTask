export type Priority = 'high' | 'medium' | 'low';

export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'dropped';

export type Task = {
  id: string;
  title: string;
  notes?: string;
  priority: Priority;
  due_date: string; // YYYY-MM-DD
  deadline_time: string; // HH:mm
  reminder_interval_minutes: number; // 0 = none, 5, 15, 30, 60
  status: TaskStatus;
  extension_count: number;
  original_due_date: string; // YYYY-MM-DD
  last_reminded_at: string | null;
  completed_at: string | null;
  created_at: string;
};

export type CreateTaskInput = {
  title: string;
  notes?: string;
  priority: Priority;
  due_date: string;
  deadline_time: string;
  reminder_interval_minutes: number;
};

export type UpdateTaskInput = Partial<CreateTaskInput> & {
  status?: TaskStatus;
  extension_count?: number;
  original_due_date?: string;
  last_reminded_at?: string | null;
  completed_at?: string | null;
};

export type AuthProvider = 'email' | 'google' | 'apple' | 'guest' | 'demo';

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  provider: AuthProvider;
  isDemo?: boolean;
};

export type ThemePreference = 'system' | 'light' | 'dark';
