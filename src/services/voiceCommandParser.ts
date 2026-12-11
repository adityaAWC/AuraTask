import type { Priority } from '../types';

function formatDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTodayISO(now: Date = new Date()): string {
  return formatDateISO(now);
}

function getTomorrowISO(now: Date = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  return formatDateISO(d);
}

function getOffsetDateISO(days: number, now: Date = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  return formatDateISO(d);
}

export type ParsedVoiceCommand =
  | {
    type: 'create';
    title: string;
    priority: Priority;
    due_date: string;
    deadline_time: string;
    reminder_interval_minutes: number;
    hasExplicitPriority: boolean;
    hasExplicitDate: boolean;
    hasExplicitTime: boolean;
    hasExplicitInterval: boolean;
  }
  | {
    type: 'update';
    query: string;
    useLastTask?: boolean;
    newTitle?: string;
    priority?: Priority;
    due_date?: string;
    deadline_time?: string;
    reminder_interval_minutes?: number;
  }
  | { type: 'done'; query: string; useLastTask?: boolean }
  | {
    type: 'extend';
    query: string;
    useLastTask?: boolean;
    due_date: string;
    deadline_time?: string;
  }
  | { type: 'drop'; query: string; useLastTask?: boolean }
  | { type: 'greeting' }
  | { type: 'list_today' }
  | { type: 'list_pending' }
  | { type: 'unknown'; raw: string };

export type ParsedReminderReply =
  | { action: 'done' }
  | { action: 'dismiss' }
  | { action: 'unknown' };

function extractPriority(text: string): Priority {
  const lower = text.toLowerCase();
  if (/\b(high|urgent|important|critical)\b/.test(lower)) return 'high';
  if (/\b(low|whenever|minor)\b/.test(lower)) return 'low';
  return 'medium';
}

function extractDate(text: string, now: Date = new Date()): string {
  const lower = text.toLowerCase();
  if (/\btomorrow\b/.test(lower)) return getTomorrowISO(now);
  if (/\btoday\b/.test(lower)) return getTodayISO(now);

  const inDaysMatch = lower.match(/\bin\s+(\d+)\s+days?\b/);
  if (inDaysMatch) {
    return getOffsetDateISO(Number(inDaysMatch[1]), now);
  }

  const isoMatch = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const weekdays = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
  ];
  for (let i = 0; i < weekdays.length; i++) {
    if (lower.includes(weekdays[i])) {
      const currentDay = now.getDay();
      let diff = (i - currentDay + 7) % 7;
      if (diff === 0) diff = 7;
      return getOffsetDateISO(diff, now);
    }
  }

  return getTodayISO(now);
}

function extractTime(text: string, now: Date = new Date()): string {
  const lower = text.toLowerCase();

  // "in half an hour" / "in 30 minutes" / "in 2 hours"
  if (/\bin\s+(?:half\s+an\s+hour|an?\s+half\s+hour)\b/.test(lower)) {
    const target = new Date(now.getTime() + 30 * 60_000);
    return `${String(target.getHours()).padStart(2, '0')}:${String(
      target.getMinutes()
    ).padStart(2, '0')}`;
  }

  const inHoursMatch = lower.match(/\bin\s+(\d+)\s*(?:hr|hrs|hour|hours)\b/);
  if (inHoursMatch) {
    const target = new Date(now.getTime() + Number(inHoursMatch[1]) * 60 * 60_000);
    return `${String(target.getHours()).padStart(2, '0')}:${String(
      target.getMinutes()
    ).padStart(2, '0')}`;
  }

  const inMinMatch = lower.match(/\bin\s+(\d+)\s*(?:min|minute|minutes)\b/);
  if (inMinMatch) {
    const target = new Date(now.getTime() + Number(inMinMatch[1]) * 60_000);
    return `${String(target.getHours()).padStart(2, '0')}:${String(
      target.getMinutes()
    ).padStart(2, '0')}`;
  }

  if (/\bnoon\b/.test(lower)) return '12:00';
  if (/\bmidnight\b/.test(lower)) return '23:59';

  // "at night 1" / "1 at night" / "night 1"
  const nightHourMatch =
    lower.match(/\b(?:at\s+)?night\s+(\d{1,2})\b/) ??
    lower.match(/\b(\d{1,2})\s+(?:at\s+)?night\b/);
  if (nightHourMatch) {
    let hour = Number(nightHourMatch[1]);
    if (hour === 12) hour = 0;
    else if (hour >= 6 && hour <= 11) hour += 12;
    return `${String(hour).padStart(2, '0')}:00`;
  }

  // "at 5:30 pm" or "at 5 pm" or "7 p m" or "7:00 p.m."
  const amPmMatch = lower.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)\b/);
  if (amPmMatch) {
    let hour = Number(amPmMatch[1]);
    const min = Number(amPmMatch[2] ?? '0');
    const period = amPmMatch[3].replace(/[\s.]+/g, '');
    if (period === 'pm' && hour < 12) hour += 12;
    if (period === 'am' && hour === 12) hour = 0;
    return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  // Bare "at 1" or "6 o'clock" without am/pm: pick the next upcoming occurrence relative to now
  const bareAtMatch =
    lower.match(/\b(\d{1,2})\s*o['’]?\s*clock\b/) ??
    lower.match(/\bat\s+(\d{1,2})\b/);
  if (bareAtMatch) {
    const rawHour = Number(bareAtMatch[1]);
    if (rawHour >= 1 && rawHour <= 12) {
      const amHour = rawHour === 12 ? 0 : rawHour;
      const pmHour = rawHour === 12 ? 12 : rawHour + 12;
      if (/\b(evening|afternoon|night)\b/.test(lower) && rawHour >= 1 && rawHour <= 11) {
        return `${String(pmHour).padStart(2, '0')}:00`;
      }
      if (/\bmorning\b/.test(lower)) {
        return `${String(amHour).padStart(2, '0')}:00`;
      }
      const currentHour = now.getHours();
      const chosen =
        amHour > currentHour ? amHour : pmHour > currentHour ? pmHour : amHour;
      return `${String(chosen).padStart(2, '0')}:00`;
    }
  }

  const hhmmMatch = lower.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (hhmmMatch) {
    return `${String(Number(hhmmMatch[1])).padStart(2, '0')}:${hhmmMatch[2]}`;
  }

  // Named parts of day
  if (/\b(morning)\b/.test(lower)) return '09:00';
  if (/\b(afternoon)\b/.test(lower)) return '14:00';
  if (/\b(evening)\b/.test(lower)) return '18:00';
  if (/\b(tonight|night)\b/.test(lower)) return '20:00';

  // Default: 1 hour from now (rounded to next 5 min)
  const fallback = new Date(now.getTime() + 60 * 60_000);
  const roundedMin = Math.ceil(fallback.getMinutes() / 5) * 5;
  fallback.setMinutes(roundedMin, 0, 0);
  return `${String(fallback.getHours()).padStart(2, '0')}:${String(
    fallback.getMinutes()
  ).padStart(2, '0')}`;
}

function extractReminderInterval(text: string): number {
  const lower = text.toLowerCase();
  if (/\bno reminder\b|\bwithout reminder\b/.test(lower)) return 0;

  const beforeMatch =
    lower.match(/\b(\d+)\s*(?:m|min|mins|minute|minutes)\s+before\b/) ??
    lower.match(/\bbefore\s+(\d+)\s*(?:m|min|mins|minute|minutes)\b/);
  if (beforeMatch) {
    return Math.max(1, Number(beforeMatch[1]));
  }

  const everyMinMatch = lower.match(
    /\b(?:every|remind(?:er)?(?:\s+every)?)\s+(\d+)\s*(?:m|min|minute|minutes)\b/
  );
  if (everyMinMatch) {
    return Math.max(1, Number(everyMinMatch[1]));
  }

  if (/\bevery\s+hour\b|\b1\s*hour\b/.test(lower)) return 60;
  return 0;
}

function cleanTaskTitle(raw: string): string {
  return raw
    .replace(
      /^(?:please\s+|can you\s+|could you\s+|i need to\s+|i want to\s+|i have to\s+)+/i,
      ''
    )
    .replace(
      /^(?:add\s+(?:a\s+)?task(?:\s+to)?|create\s+(?:a\s+)?task(?:\s+to)?|remind\s+me\s+(?:\d+\s*(?:m|min|mins|minute|minutes)\s+before\s+(?:\d{1,2}(?::\d{2})?(?:\s*(?:a\s*m|p\s*m))?\s+)?)?(?:to)?|schedule(?:\s+a)?|new\s+task)\s+/i,
      ''
    )
    .replace(/\b(?:high|medium|low|urgent|important)\s+priority\b/gi, '')
    .replace(/\bpriority\s+(?:high|medium|low)\b/gi, '')
    .replace(/\b(?:today|tomorrow|tonight|this\s+morning|this\s+afternoon|this\s+evening|noon|midnight)\b/gi, '')
    .replace(/\b(?:in\s+the\s+)?(?:morning|afternoon|evening|night)\b/gi, '')
    .replace(/\b(?:on\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, '')
    .replace(
      /\b(?:before\s+\d+\s*(?:m|min|mins|minute|minutes)(?:\s+of\s+\d{1,2}(?::\d{2})?\s*(?:a\s*m|p\s*m))?|\d+\s*(?:m|min|mins|minute|minutes)\s+before(?:\s+\d{1,2}(?::\d{2})?\s*(?:a\s*m|p\s*m))?)\b/gi,
      ''
    )
    .replace(/(?:,?\s*\band\s+(?:also\s+)?)?\bremind(?:\s+me)?\b/gi, '')
    .replace(/\b(?:at\s+|before\s+|by\s+)?night\s+\d{1,2}\b/gi, '')
    .replace(/\b\d{1,2}\s+(?:at\s+)?night\b/gi, '')
    .replace(/\b(?:at\s+|before\s+|by\s+)?\d{1,2}\s*o['’]?\s*clock\b/gi, '')
    .replace(/\bo['’]?\s*clock\b/gi, '')
    .replace(/\b(?:at\s+|before\s+|by\s+)?\d{1,2}(?::\d{2})?\s*(?:a\.?\s*m\.?|p\.?\s*m\.?)(?=\s|$|[.,])/gi, '')
    .replace(/\b(?:at|before|by)\s+\d{1,2}\b/gi, '')
    .replace(/\b(?:and\s+also|and)\s*$/gi, '')
    .replace(/\b(?:at\s+)?([01]?\d|2[0-3]):[0-5]\d\b/gi, '')
    .replace(/\bin\s+(?:half\s+an\s+hour|an?\s+half\s+hour|\d+\s*(?:min|minute|minutes|hr|hrs|hour|hours|days?))\b/gi, '')
    .replace(
      /\b(?:with\s+)?(?:every|remind(?:er)?(?:\s+every)?)\s+\d+\s*(?:m|min|minute|minutes|hour|hours)\b/gi,
      ''
    )
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,.-]+|[\s,.-]+$/g, '')
    .trim();
}

export function parseVoiceCommand(
  input: string,
  now: Date = new Date()
): ParsedVoiceCommand {
  const wakeStripped = extractWakeWordCommand(input);
  const trimmed = (wakeStripped.matched ? wakeStripped.command : input).trim();
  const lower = trimmed.toLowerCase();

  if (!trimmed) {
    return { type: 'unknown', raw: input };
  }

  // Casual greeting / check-in
  if (
    /^(?:hi|hello|hey|good morning|good afternoon|good evening|how are you|what's up|whats up)\b[!.?]*$/i.test(
      lower
    )
  ) {
    return { type: 'greeting' };
  }

  const usesPronoun = /\b(it|that|this|that task|this task)\b/i.test(lower);

  // Query Today / Pending
  if (
    (/\b(what|show|read|list|how)\b.*\b(today|schedule|tasks|day|left)\b/.test(lower) ||
      /\bwhat do i have\b/.test(lower)) &&
    !/\b(overdue|pending)\b/.test(lower)
  ) {
    return { type: 'list_today' };
  }
  if (
    /\b(overdue|pending)\b/.test(lower) &&
    /\b(what|show|read|list|any|anything)\b/.test(lower)
  ) {
    return { type: 'list_pending' };
  }

  // Done command
  if (
    /\b(i have done|i've done|i did|mark .* done|complete|completed|finished)\b/.test(
      lower
    )
  ) {
    const query = trimmed
      .replace(
        /^(?:actually\s+)?(?:i have done|i've done|i did|mark|complete|completed|finished)\s*/i,
        ''
      )
      .replace(/\b(?:as\s+)?(?:done|completed|task|the task|it|that|this)\b/gi, '')
      .trim();
    return { type: 'done', query, useLastTask: usesPronoun || !query };
  }

  // Extend / Reschedule command
  if (/\b(extend|push|reschedule|move)\b/.test(lower)) {
    const due_date = extractDate(trimmed, now);
    const hasExplicitTime =
      /\b(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i.test(lower) ||
      /\b([01]?\d|2[0-3]):[0-5]\d\b/.test(lower);
    const deadline_time = hasExplicitTime ? extractTime(trimmed, now) : undefined;
    const query = trimmed
      .replace(/^(?:actually\s+)?(?:extend|push|reschedule|move)\s+/i, '')
      .replace(/\b(?:to\s+)?(?:today|tomorrow)\b/gi, '')
      .replace(
        /\b(?:before\s+\d+\s*(?:m|min|mins|minute|minutes)(?:\s+of\s+\d{1,2}(?::\d{2})?\s*(?:a\s*m|p\s*m))?|\d+\s*(?:m|min|mins|minute|minutes)\s+before(?:\s+\d{1,2}(?::\d{2})?\s*(?:a\s*m|p\s*m))?)\b/gi,
        ''
      )
      .replace(/(?:,?\s*\band\s+(?:also\s+)?)?\bremind(?:\s+me)?\b/gi, '')
      .replace(/\b(?:at\s+|before\s+|by\s+)?night\s+\d{1,2}\b/gi, '')
      .replace(/\b\d{1,2}\s+(?:at\s+)?night\b/gi, '')
      .replace(/\b(?:at\s+|before\s+|by\s+)?\d{1,2}\s*o['’]?\s*clock\b/gi, '')
      .replace(/\bo['’]?\s*clock\b/gi, '')
      .replace(/\b(?:at\s+|before\s+|by\s+)?\d{1,2}(?::\d{2})?\s*(?:a\.?\s*m\.?|p\.?\s*m\.?)(?=\s|$|[.,])/gi, '')
      .replace(/\b(?:at|before|by)\s+\d{1,2}\b/gi, '')
      .replace(/\b(?:and\s+also|and)\s*$/gi, '')
      .replace(/\b(?:the\s+)?(?:task|it|that|this)\b/gi, '')
      .trim();
    return {
      type: 'extend',
      query,
      useLastTask: usesPronoun || !query,
      due_date,
      deadline_time,
    };
  }

  // Update / Change / Rename / "make it 6 pm" command
  if (
    /^(?:actually\s+)?(?:update|change|edit|modify|rename|make|set)\b/i.test(
      lower
    )
  ) {
    const renameMatch = trimmed.match(
      /^(?:actually\s+)?(?:rename|update|change|edit|modify)\s+(?:title\s+of\s+)?(.+?)\s+(?:to|into)\s+(.+)$/i
    );

    const hasPriority = /\b(high|urgent|important|critical|medium|normal|low|minor)\b/i.test(lower);
    const hasDate =
      /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2}|in\s+\d+\s+days?)\b/i.test(
        lower
      );
    const hasTime =
      /\b(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i.test(lower) ||
      /\b([01]?\d|2[0-3]):[0-5]\d\b/.test(lower) ||
      /\bin\s+\d+\s*(?:min|minute|minutes)\b/i.test(lower);
    const hasInterval =
      /\b(no reminder|without reminder|every\s+\d+|every\s+hour|remind(?:er)?(?:\s+to)?\s+(?:every\s+)?\d+)\b/i.test(
        lower
      );

    const isPureRename =
      Boolean(renameMatch) && !hasPriority && !hasDate && !hasTime && !hasInterval;

    const query = isPureRename && renameMatch
      ? renameMatch[1].replace(/\b(?:the\s+)?(?:task|it|that|this)\b/gi, '').trim()
      : cleanTaskTitle(
        trimmed
          .replace(/^(?:actually\s+)?(?:update|change|edit|modify|rename|make|set)\s+/i, '')
          .replace(/\b(?:priority|time|date|deadline|reminder|instead)\b/gi, '')
          .replace(/\b(?:to|for|of|it|that|this)\b/gi, ' ')
      );

    return {
      type: 'update',
      query,
      useLastTask: usesPronoun || !query,
      newTitle: isPureRename && renameMatch ? renameMatch[2].trim() : undefined,
      priority: hasPriority ? extractPriority(trimmed) : undefined,
      due_date: hasDate ? extractDate(trimmed, now) : undefined,
      deadline_time: hasTime ? extractTime(trimmed, now) : undefined,
      reminder_interval_minutes: hasInterval
        ? extractReminderInterval(trimmed)
        : undefined,
    };
  }

  // Drop / Delete command
  if (/\b(drop|delete|remove|cancel)\b/.test(lower)) {
    const query = trimmed
      .replace(/^(?:drop|delete|remove|cancel)\s+/i, '')
      .replace(/\b(?:the\s+)?task\b/gi, '')
      .trim();
    return { type: 'drop', query };
  }

  // Create command (explicit trigger or natural phrase)
  const title = cleanTaskTitle(trimmed) || trimmed;
  const hasExplicitPriority = /\b(high|urgent|important|critical|medium|normal|low|minor)\b/i.test(lower);
  const hasExplicitDate =
    /\b(today|tomorrow|tonight|this\s+morning|this\s+afternoon|this\s+evening|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2}|in\s+\d+\s+days?)\b/i.test(
      lower
    );
  const hasExplicitTime =
    /\b(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:a\s*m|p\s*m)\b/i.test(lower) ||
    /\b(?:at\s+)?night\s+\d{1,2}\b/i.test(lower) ||
    /\b\d{1,2}\s+(?:at\s+)?night\b/i.test(lower) ||
    /\bat\s+\d{1,2}\b/i.test(lower) ||
    /\b([01]?\d|2[0-3]):[0-5]\d\b/.test(lower) ||
    /\bin\s+(?:half\s+an\s+hour|an?\s+half\s+hour|\d+\s*(?:min|minute|minutes|hr|hrs|hour|hours))\b/i.test(
      lower
    ) ||
    /\b(morning|afternoon|evening|tonight|noon|midnight)\b/i.test(lower);
  const hasExplicitInterval =
    /\b(no reminder|without reminder|every\s+\d+|every\s+hour|remind(?:er)?\s+\d+|\d+\s*(?:m|min|mins|minute|minutes)\s+before|before\s+\d+\s*(?:m|min|mins|minute|minutes))\b/i.test(
      lower
    );

  return {
    type: 'create',
    title: title.charAt(0).toUpperCase() + title.slice(1),
    priority: extractPriority(trimmed),
    due_date: extractDate(trimmed, now),
    deadline_time: extractTime(trimmed, now),
    reminder_interval_minutes: extractReminderInterval(trimmed),
    hasExplicitPriority,
    hasExplicitDate,
    hasExplicitTime,
    hasExplicitInterval,
  };
}

export function parseDateAnswer(input: string, now: Date = new Date()): string {
  return extractDate(input, now);
}

export function parseTimeAnswer(input: string, now: Date = new Date()): string {
  return extractTime(input, now);
}

export function parsePriorityAnswer(input: string): Priority {
  return extractPriority(input);
}

export function parseIntervalAnswer(input: string): number {
  const lower = input.toLowerCase();
  if (/\b(none|no|off|0)\b/.test(lower)) return 0;
  const numMatch = lower.match(/(\d+)/);
  if (numMatch) {
    if (/\bhour\b/.test(lower)) return Math.max(1, Number(numMatch[1]) * 60);
    return Math.max(1, Number(numMatch[1]));
  }
  return extractReminderInterval(input);
}

export function parseReminderReply(transcript: string): ParsedReminderReply {
  const lower = transcript.toLowerCase().trim();
  if (!lower) return { action: 'unknown' };

  if (
    /\b(done|finished|completed|did it|i have done|i've done|complete)\b/.test(
      lower
    )
  ) {
    return { action: 'done' };
  }

  if (/\b(dismiss|close|stop|cancel|ignore)\b/.test(lower)) {
    return { action: 'dismiss' };
  }

  return { action: 'unknown' };
}

export function extractWakeWordCommand(transcript: string): {
  matched: boolean;
  command: string;
} {
  const trimmed = transcript.trim();
  const match = trimmed.match(/\bhello\s+app\b[\s,.:!?-]*(.*)$/i);
  if (!match) {
    return { matched: false, command: '' };
  }
  return { matched: true, command: (match[1] ?? '').trim() };
}
