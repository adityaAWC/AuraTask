import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { Task } from '@/types';

const STORAGE_KEY = 'aura_laptop_code';
const RELAY_URL = 'https://ntfy.sh';

function getSupabaseConfig(): { url: string; key: string } | null {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
    const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
    if (!url || !key) return null;
    return { url: url.replace(/\/+$/, ''), key };
}

export const CODE_LENGTH = 16;

/** "k7qm-4t2x 9pwd h6ra" -> "K7QM4T2X9PWDH6RA" */
export function normalizeCode(raw: string): string {
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** "K7QM4T2X9PWDH6RA" -> "K7QM-4T2X-9PWD-H6RA" */
export function prettyCode(code: string): string {
    return code.match(/.{1,4}/g)?.join('-') ?? code;
}

function topicFor(code: string): string {
    return `auratask-${code.toLowerCase()}`;
}

async function readStored(): Promise<string | null> {
    try {
        if (Platform.OS === 'web') {
            return typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
        }
        return await SecureStore.getItemAsync(STORAGE_KEY);
    } catch {
        return null;
    }
}

async function writeStored(value: string | null): Promise<void> {
    try {
        if (Platform.OS === 'web') {
            if (typeof localStorage === 'undefined') return;
            if (value === null) localStorage.removeItem(STORAGE_KEY);
            else localStorage.setItem(STORAGE_KEY, value);
            return;
        }
        if (value === null) await SecureStore.deleteItemAsync(STORAGE_KEY);
        else await SecureStore.setItemAsync(STORAGE_KEY, value);
    } catch {
        // Storage problems should never crash the app
    }
}

export async function getPairCode(): Promise<string | null> {
    const stored = await readStored();
    return stored && stored.length === CODE_LENGTH ? stored : null;
}

export async function setPairCode(code: string): Promise<void> {
    await writeStored(code);
}

export async function clearPairCode(): Promise<void> {
    await writeStored(null);
}

type LaptopMessage = {
    title: string;
    message: string;
    priority?: 1 | 2 | 3 | 4 | 5;
    tags?: string[];
};

/** Sends one short message to the paired laptop. Returns true if the relay accepted it. */
export async function sendToLaptop(payload: LaptopMessage): Promise<boolean> {
    const code = await getPairCode();
    if (!code) return false; // not paired yet

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
        const res = await fetch(RELAY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                topic: topicFor(code),
                title: payload.title,
                message: payload.message,
                priority: payload.priority ?? 3,
                tags: payload.tags ?? [],
            }),
            signal: controller.signal,
        });
        return res.ok;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

const PRIORITY_MAP: Record<string, 2 | 3 | 4> = { high: 4, medium: 3, low: 2 };

/** Called when a reminder fires on the phone. Keep the text short and non-sensitive. */
export function sendReminderToLaptop(task: Task): Promise<boolean> {
    return sendToLaptop({
        title: task.title,
        message: `Due ${task.due_date} at ${task.deadline_time} • ${task.priority} priority`,
        priority: PRIORITY_MAP[task.priority] ?? 3,
        tags: ['alarm_clock'],
    });
}

/** Push current task list snapshot to the paired laptop webpage. */
export async function syncTasksToLaptop(tasks: Task[]): Promise<boolean> {
    const code = await getPairCode();
    if (!code) return false;

    const compact = tasks.slice(0, 50).map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        due_date: t.due_date,
        deadline_time: t.deadline_time,
        status: t.status,
        reminder_interval_minutes: t.reminder_interval_minutes,
    }));

    const sb = getSupabaseConfig();
    if (sb) {
        try {
            await fetch(`${sb.url}/rest/v1/auratask_sync`, {
                method: 'POST',
                headers: {
                    apikey: sb.key,
                    Authorization: `Bearer ${sb.key}`,
                    'Content-Type': 'application/json',
                    Prefer: 'resolution=merge-duplicates',
                },
                body: JSON.stringify({
                    pair_code: code,
                    tasks: compact,
                    updated_at: new Date().toISOString(),
                }),
            });
        } catch {
            // Continue to relay below
        }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
        const res = await fetch(`${RELAY_URL}/${topicFor(code)}-tasks`, {
            method: 'POST',
            body: JSON.stringify({ type: 'tasks_sync', tasks: compact }),
            signal: controller.signal,
        });
        return res.ok;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

export type IncomingLaptopAction =
    | {
        type: 'create_task';
        id: string;
        time: number;
        title: string;
        priority: 'high' | 'medium' | 'low';
        due_date: string;
        deadline_time: string;
        reminder_interval_minutes: number;
      }
    | {
        type: 'update_task';
        id: string;
        time: number;
        taskId: string;
        title?: string;
        priority?: 'high' | 'medium' | 'low';
        due_date?: string;
        deadline_time?: string;
        reminder_interval_minutes?: number;
        status?: 'todo' | 'in_progress' | 'done' | 'dropped';
      }
    | {
        type: 'delete_task';
        id: string;
        time: number;
        taskId: string;
      }
    | {
        type: 'unpair';
        id: string;
        time: number;
      };

/** Poll the laptop-to-phone inbox topic for tasks created/updated/deleted on the webpage. */
export async function pollIncomingLaptopTasks(sinceEpochSec: number): Promise<IncomingLaptopAction[]> {
    const code = await getPairCode();
    if (!code) return [];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
        const res = await fetch(
            `${RELAY_URL}/${topicFor(code)}-inbox/json?poll=1&since=${Math.max(1, sinceEpochSec)}`,
            { signal: controller.signal }
        );
        if (!res.ok) return [];
        const text = await res.text();
        const results: IncomingLaptopAction[] = [];
        for (const line of text.split('\n')) {
            if (!line.trim()) continue;
            try {
                const evt = JSON.parse(line) as { id?: string; time?: number; event?: string; message?: string };
                if (evt.event !== 'message' || !evt.message) continue;
                const payload = JSON.parse(evt.message) as {
                    type?: string;
                    taskId?: string;
                    title?: string;
                    priority?: 'high' | 'medium' | 'low';
                    due_date?: string;
                    deadline_time?: string;
                    reminder_interval_minutes?: number;
                    status?: 'todo' | 'in_progress' | 'done' | 'dropped';
                };
                const evtId = evt.id ?? String(evt.time ?? Date.now());
                const evtTime = evt.time ?? Math.floor(Date.now() / 1000);
                if (payload.type === 'create_task' && payload.title?.trim()) {
                    results.push({
                        type: 'create_task',
                        id: evtId,
                        time: evtTime,
                        title: payload.title.trim(),
                        priority: payload.priority ?? 'medium',
                        due_date: payload.due_date ?? '',
                        deadline_time: payload.deadline_time ?? '18:00',
                        reminder_interval_minutes: Number(payload.reminder_interval_minutes ?? 0),
                    });
                } else if (payload.type === 'update_task' && payload.taskId) {
                    results.push({
                        type: 'update_task',
                        id: evtId,
                        time: evtTime,
                        taskId: payload.taskId,
                        title: payload.title?.trim(),
                        priority: payload.priority,
                        due_date: payload.due_date,
                        deadline_time: payload.deadline_time,
                        reminder_interval_minutes: payload.reminder_interval_minutes,
                        status: payload.status,
                    });
                } else if (payload.type === 'delete_task' && payload.taskId) {
                    results.push({
                        type: 'delete_task',
                        id: evtId,
                        time: evtTime,
                        taskId: payload.taskId,
                    });
                } else if (payload.type === 'unpair') {
                    results.push({
                        type: 'unpair',
                        id: evtId,
                        time: evtTime,
                    });
                }
            } catch {
                // Ignore malformed lines
            }
        }
        return results;
    } catch {
        return [];
    } finally {
        clearTimeout(timer);
    }
}