import assert from 'node:assert/strict';
import test from 'node:test';

import {
  extractWakeWordCommand,
  parseReminderReply,
  parseVoiceCommand,
} from '../../services/voiceCommandParser.ts';
import type { Task } from '../../types/index.ts';
import {
  computeReminderDates,
  getPendingOverdueTasks,
  getTodayTasks,
  isTaskOverdue,
  shouldTriggerExtensionWarning,
} from '../task-rules.ts';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't-1',
    title: 'Sample task',
    priority: 'medium',
    due_date: '2026-12-08',
    deadline_time: '15:00',
    reminder_interval_minutes: 30,
    status: 'todo',
    extension_count: 0,
    original_due_date: '2026-12-08',
    last_reminded_at: null,
    completed_at: null,
    created_at: '2026-12-08T08:00:00.000Z',
    ...overrides,
  };
}

test('extension rule triggers warning at extension_count >= 3', () => {
  assert.equal(shouldTriggerExtensionWarning(0), false);
  assert.equal(shouldTriggerExtensionWarning(1), false);
  assert.equal(shouldTriggerExtensionWarning(2), false);
  assert.equal(shouldTriggerExtensionWarning(3), true);
  assert.equal(shouldTriggerExtensionWarning(5), true);
});

test('computeReminderDates schedules early reminder and deadline reminder', () => {
  const task = makeTask({
    due_date: '2026-12-08',
    deadline_time: '20:00',
    reminder_interval_minutes: 10,
    status: 'todo',
  });
  const now = new Date(2026, 11, 8, 19, 0); // 7:00 PM
  const dates = computeReminderDates(task, now);

  assert.equal(dates.length, 2);
  assert.equal(dates[0].getHours(), 19);
  assert.equal(dates[0].getMinutes(), 50);
  assert.equal(dates[1].getHours(), 20);
  assert.equal(dates[1].getMinutes(), 0);
});

test('computeReminderDates returns empty for done or dropped tasks', () => {
  const now = new Date(2026, 11, 8, 10, 0);

  assert.equal(
    computeReminderDates(makeTask({ status: 'done' }), now).length,
    0
  );
  assert.equal(
    computeReminderDates(makeTask({ status: 'dropped' }), now).length,
    0
  );
});

test('Today query returns tasks due today sorted by priority then deadline', () => {
  const today = '2026-12-08';
  const tasks: Task[] = [
    makeTask({ id: 'low-early', priority: 'low', due_date: today, deadline_time: '09:00' }),
    makeTask({ id: 'high-late', priority: 'high', due_date: today, deadline_time: '18:00' }),
    makeTask({ id: 'high-early', priority: 'high', due_date: today, deadline_time: '10:00' }),
    makeTask({ id: 'med-mid', priority: 'medium', due_date: today, deadline_time: '12:00' }),
    makeTask({ id: 'yesterday', priority: 'high', due_date: '2026-12-07', deadline_time: '09:00' }),
  ];

  const result = getTodayTasks(tasks, today);
  assert.deepEqual(
    result.map((t) => t.id),
    ['high-early', 'high-late', 'med-mid', 'low-early']
  );
});

test('Pending query returns unfinished tasks with due_date before today', () => {
  const today = '2026-12-08';
  const tasks: Task[] = [
    makeTask({ id: 'overdue-todo', due_date: '2026-12-06', status: 'todo', priority: 'medium' }),
    makeTask({ id: 'overdue-prog', due_date: '2026-12-07', status: 'in_progress', priority: 'high' }),
    makeTask({ id: 'overdue-done', due_date: '2026-12-07', status: 'done' }),
    makeTask({ id: 'overdue-dropped', due_date: '2026-12-07', status: 'dropped' }),
    makeTask({ id: 'today-todo', due_date: today, status: 'todo' }),
    makeTask({ id: 'future-todo', due_date: '2026-12-09', status: 'todo' }),
  ];

  const result = getPendingOverdueTasks(tasks, today);
  assert.deepEqual(
    result.map((t) => t.id),
    ['overdue-todo', 'overdue-prog']
  );
});

test('isTaskOverdue marks unfinished tasks past deadline as overdue', () => {
  const now = new Date(2026, 11, 8, 15, 30);

  assert.equal(
    isTaskOverdue(
      makeTask({ due_date: '2026-12-08', deadline_time: '15:00', status: 'todo' }),
      now
    ),
    true
  );
  assert.equal(
    isTaskOverdue(
      makeTask({ due_date: '2026-12-08', deadline_time: '16:00', status: 'todo' }),
      now
    ),
    false
  );
  assert.equal(
    isTaskOverdue(
      makeTask({ due_date: '2026-12-08', deadline_time: '15:00', status: 'done' }),
      now
    ),
    false
  );
});

test('parseVoiceCommand parses natural create, done, and update commands', () => {
  const now = new Date(2026, 11, 8, 10, 0);

  const createCmd = parseVoiceCommand(
    'Add task buy groceries tomorrow at 5 pm high priority remind every 5 minutes',
    now
  );
  assert.equal(createCmd.type, 'create');
  if (createCmd.type === 'create') {
    assert.equal(createCmd.title, 'Buy groceries');
    assert.equal(createCmd.priority, 'high');
    assert.equal(createCmd.due_date, '2026-12-09');
    assert.equal(createCmd.deadline_time, '17:00');
    assert.equal(createCmd.reminder_interval_minutes, 5);
  }

  const doneCmd = parseVoiceCommand('I have done buy groceries', now);
  assert.equal(doneCmd.type, 'done');

  const updateCmd = parseVoiceCommand(
    'Update buy groceries to high priority at 7 pm',
    now
  );
  assert.equal(updateCmd.type, 'update');
  if (updateCmd.type === 'update') {
    assert.equal(updateCmd.priority, 'high');
    assert.equal(updateCmd.deadline_time, '19:00');
  }

  const naturalCmd = parseVoiceCommand(
    'Can you please remind me to call mom tonight',
    now
  );
  assert.equal(naturalCmd.type, 'create');
  if (naturalCmd.type === 'create') {
    assert.equal(naturalCmd.title, 'Call mom');
    assert.equal(naturalCmd.deadline_time, '20:00');
    assert.equal(naturalCmd.hasExplicitTime, true);
  }
});

test('parseReminderReply handles done and dismiss', () => {
  assert.deepEqual(parseReminderReply('I have done the task'), { action: 'done' });
  assert.deepEqual(parseReminderReply('Dismiss'), { action: 'dismiss' });
});

test('extractWakeWordCommand captures one-breath command after Hello App', () => {
  assert.deepEqual(
    extractWakeWordCommand('Hello App, add task buy milk tomorrow at 5 pm'),
    { matched: true, command: 'add task buy milk tomorrow at 5 pm' }
  );
  assert.deepEqual(extractWakeWordCommand('hello app'), {
    matched: true,
    command: '',
  });
  assert.deepEqual(extractWakeWordCommand('Add task buy milk'), {
    matched: false,
    command: '',
  });
});

test('parseVoiceCommand handles greetings and context-aware pronoun follow-ups', () => {
  const now = new Date(2026, 11, 8, 10, 0);

  assert.equal(parseVoiceCommand('Hey', now).type, 'greeting');

  const makeIt = parseVoiceCommand('Make it 6 pm', now);
  assert.equal(makeIt.type, 'update');
  if (makeIt.type === 'update') {
    assert.equal(makeIt.useLastTask, true);
    assert.equal(makeIt.deadline_time, '18:00');
  }

  const markThat = parseVoiceCommand('Actually mark that done', now);
  assert.equal(markThat.type, 'done');
  if (markThat.type === 'done') {
    assert.equal(markThat.useLastTask, true);
  }
});

test('parseVoiceCommand parses one-go "Remind me 10 min before 7 p m to go home today at 7 pm"', () => {
  const now = new Date(2026, 11, 10, 9, 15);
  const cmd = parseVoiceCommand(
    'Remind me 10 min before 7 p m to go home today at 7 pm',
    now
  );
  assert.equal(cmd.type, 'create');
  if (cmd.type === 'create') {
    assert.equal(cmd.title, 'Go home');
    assert.equal(cmd.due_date, '2026-12-10');
    assert.equal(cmd.deadline_time, '19:00');
    assert.equal(cmd.reminder_interval_minutes, 10);
    assert.equal(cmd.hasExplicitDate, true);
    assert.equal(cmd.hasExplicitTime, true);
    assert.equal(cmd.hasExplicitInterval, true);
  }

  const cmd2 = parseVoiceCommand(
    'remind me to go home at 8 pm today before 10 minutes of 8 pm',
    now
  );
  assert.equal(cmd2.type, 'create');
  if (cmd2.type === 'create') {
    assert.equal(cmd2.title, 'Go home');
    assert.equal(cmd2.due_date, '2026-12-10');
    assert.equal(cmd2.deadline_time, '20:00');
    assert.equal(cmd2.reminder_interval_minutes, 10);
    assert.equal(cmd2.hasExplicitDate, true);
    assert.equal(cmd2.hasExplicitTime, true);
    assert.equal(cmd2.hasExplicitInterval, true);
  }

  const lunchCmd = parseVoiceCommand('Remind me to take a lunch at 1', now);
  assert.equal(lunchCmd.type, 'create');
  if (lunchCmd.type === 'create') {
    assert.equal(lunchCmd.title, 'Take a lunch');
    assert.equal(lunchCmd.deadline_time, '13:00');
  }

  const nightCmd = parseVoiceCommand('Remind me to sleep at night 1', now);
  assert.equal(nightCmd.type, 'create');
  if (nightCmd.type === 'create') {
    assert.equal(nightCmd.title, 'Sleep');
    assert.equal(nightCmd.deadline_time, '01:00');
  }

  const scooterCmd = parseVoiceCommand(
    'remind me to fill petrol into the scooter at 7:00 p.m. and also remind before 10 minutes',
    now
  );
  assert.equal(scooterCmd.type, 'create');
  if (scooterCmd.type === 'create') {
    assert.equal(scooterCmd.title, 'Fill petrol into the scooter');
    assert.equal(scooterCmd.deadline_time, '19:00');
    assert.equal(scooterCmd.reminder_interval_minutes, 10);
  }

  const oclockCmd = parseVoiceCommand(
    "remind me to go to home at 6 o'clock in the evening and also remind me before 10 minutes",
    now
  );
  assert.equal(oclockCmd.type, 'create');
  if (oclockCmd.type === 'create') {
    assert.equal(oclockCmd.title, 'Go to home');
    assert.equal(oclockCmd.deadline_time, '18:00');
    assert.equal(oclockCmd.reminder_interval_minutes, 10);
  }
});
