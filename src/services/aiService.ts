import {
  deleteSecureItem,
  getSecureItem,
  setSecureItem,
} from '@/services/storage';
import {
  ParsedVoiceCommand,
  parseVoiceCommand,
} from '@/services/voiceCommandParser';
import { Priority, Task } from '@/types';
import { formatDateISO } from '@/utils/task-rules';

const GEMINI_KEY_STORAGE = 'voicecue_gemini_api_key';
let cachedUserApiKey: string | null = null;

export type AiResolution = {
  command: ParsedVoiceCommand;
  source: 'gemini' | 'local';
  aiReply?: string;
  quotaReached?: boolean;
};

type GeminiJsonShape = {
  type?:
    | 'create'
    | 'update'
    | 'done'
    | 'extend'
    | 'drop'
    | 'list_today'
    | 'list_pending'
    | 'unknown';
  title?: string;
  query?: string;
  newTitle?: string;
  priority?: Priority;
  due_date?: string;
  deadline_time?: string;
  reminder_interval_minutes?: number;
  hasExplicitDate?: boolean;
  hasExplicitTime?: boolean;
  hasExplicitPriority?: boolean;
  hasExplicitInterval?: boolean;
  reply?: string;
};

function getGeminiApiKey(): string {
  return cachedUserApiKey || process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';
}

export const aiService = {
  async loadUserApiKey(): Promise<string> {
    if (cachedUserApiKey !== null) return cachedUserApiKey;
    const saved = await getSecureItem(GEMINI_KEY_STORAGE);
    const resolved = saved?.trim() || '';
    cachedUserApiKey = resolved;
    return resolved;
  },

  async setUserApiKey(key: string): Promise<void> {
    const trimmed = key.trim();
    cachedUserApiKey = trimmed;
    if (trimmed) {
      await setSecureItem(GEMINI_KEY_STORAGE, trimmed);
    } else {
      await deleteSecureItem(GEMINI_KEY_STORAGE);
    }
  },

  isGeminiConfigured(): boolean {
    return Boolean(getGeminiApiKey());
  },

  async interpretVoiceCommand(
    transcript: string,
    activeTasks: Task[],
    now: Date = new Date(),
    recentMessages: { sender: 'user' | 'assistant'; text: string }[] = []
  ): Promise<AiResolution> {
    if (cachedUserApiKey === null) {
      await this.loadUserApiKey();
    }
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      return {
        command: parseVoiceCommand(transcript, now),
        source: 'local',
      };
    }

    const todayISO = formatDateISO(now);
    const timeNow = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const taskContext = activeTasks
      .slice(0, 15)
      .map(
        (t) =>
          `- "${t.title}" (status: ${t.status}, priority: ${t.priority}, due: ${t.due_date} ${t.deadline_time})`
      )
      .join('\n');

    const conversationContext = recentMessages
      .slice(-6)
      .map((m) => `${m.sender === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
      .join('\n');

    const prompt = `You are VoiceCue, a concise, human-like English voice assistant inside a To-Do Reminder app.
Current local date: ${todayISO}, current time: ${timeNow}.
Existing tasks:
${taskContext || '(none)'}

Recent conversation:
${conversationContext || '(none)'}

User just said: "${transcript}"

Use the recent conversation and existing tasks to understand context (e.g. "make it 6 pm", "mark that done", "10 minutes before"). Note: reminder_interval_minutes is how many minutes BEFORE the deadline to send a single reminder (0 if not requested).

Return ONLY valid JSON matching one of these command types:
- create: { "type": "create", "title": string, "priority": "high"|"medium"|"low", "due_date": "YYYY-MM-DD", "deadline_time": "HH:mm", "reminder_interval_minutes": number, "hasExplicitDate": boolean, "hasExplicitTime": boolean, "hasExplicitPriority": boolean, "hasExplicitInterval": boolean }
- update: { "type": "update", "query": string, "newTitle"?: string, "priority"?: "high"|"medium"|"low", "due_date"?: "YYYY-MM-DD", "deadline_time"?: "HH:mm", "reminder_interval_minutes"?: number }
- done: { "type": "done", "query": string }
- extend: { "type": "extend", "query": string, "due_date": "YYYY-MM-DD", "deadline_time"?: "HH:mm" }
- drop: { "type": "drop", "query": string }
- list_today: { "type": "list_today" }
- list_pending: { "type": "list_pending" }
- unknown: { "type": "unknown", "reply": string }`;

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (!res.ok) {
        return {
          command: parseVoiceCommand(transcript, now),
          source: 'local',
          quotaReached: res.status === 429,
        };
      }

      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        return { command: parseVoiceCommand(transcript, now), source: 'local' };
      }

      const parsed = JSON.parse(rawText) as GeminiJsonShape;
      switch (parsed.type) {
        case 'create':
          return {
            source: 'gemini',
            command: {
              type: 'create',
              title: parsed.title?.trim() || transcript,
              priority: parsed.priority ?? 'medium',
              due_date: parsed.due_date ?? todayISO,
              deadline_time: parsed.deadline_time ?? '15:00',
              reminder_interval_minutes: parsed.reminder_interval_minutes ?? 0,
              hasExplicitDate: Boolean(parsed.hasExplicitDate),
              hasExplicitTime: Boolean(parsed.hasExplicitTime),
              hasExplicitPriority: Boolean(parsed.hasExplicitPriority),
              hasExplicitInterval: Boolean(parsed.hasExplicitInterval),
            },
          };
        case 'update':
          return {
            source: 'gemini',
            command: {
              type: 'update',
              query: parsed.query ?? '',
              newTitle: parsed.newTitle,
              priority: parsed.priority,
              due_date: parsed.due_date,
              deadline_time: parsed.deadline_time,
              reminder_interval_minutes: parsed.reminder_interval_minutes,
            },
          };
        case 'done':
          return {
            source: 'gemini',
            command: { type: 'done', query: parsed.query ?? '' },
          };
        case 'extend':
          return {
            source: 'gemini',
            command: {
              type: 'extend',
              query: parsed.query ?? '',
              due_date: parsed.due_date ?? todayISO,
              deadline_time: parsed.deadline_time,
            },
          };
        case 'drop':
          return {
            source: 'gemini',
            command: { type: 'drop', query: parsed.query ?? '' },
          };
        case 'list_today':
          return { source: 'gemini', command: { type: 'list_today' } };
        case 'list_pending':
          return { source: 'gemini', command: { type: 'list_pending' } };
        default:
          return {
            source: 'gemini',
            aiReply: parsed.reply,
            command: { type: 'unknown', raw: transcript },
          };
      }
    } catch {
      return {
        command: parseVoiceCommand(transcript, now),
        source: 'local',
      };
    }
  },
};
