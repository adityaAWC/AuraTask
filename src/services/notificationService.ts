import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import type * as NotificationsType from 'expo-notifications';
import { Platform } from 'react-native';

import { taskService } from '@/services/taskService';
import { Task } from '@/types';
import { computeReminderDates, isUnfinishedStatus } from '@/utils/task-rules';

export const REMINDER_CATEGORY_ID = 'task-reminder';
export const ACTION_DONE = 'done';
const ANDROID_CHANNEL_ID = 'task-voice-reminders';
const VOICE_NOTIFICATION_SOUND = 'voice_reminder.wav';

const isExpoGo = Constants.executionEnvironment === 'storeClient';
let handlerConfigured = false;

export function getNotificationsModule(): typeof NotificationsType | null {
  if (Platform.OS === 'web') return null;
  if (!requireOptionalNativeModule('ExpoApplication')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-notifications') as typeof NotificationsType;
    if (!handlerConfigured) {
      handlerConfigured = true;
      mod.setNotificationHandler({
        handleNotification: async (notification) => {
          const taskId = notification.request.content.data?.taskId;
          if (typeof taskId === 'string') {
            const task = await taskService.getById(taskId);
            if (!task || !isUnfinishedStatus(task.status)) {
              return {
                shouldShowBanner: false,
                shouldShowList: false,
                shouldPlaySound: false,
                shouldSetBadge: false,
              };
            }
          }
          return {
            shouldShowBanner: true,
            shouldShowList: true,
            // Foreground voice is spoken by ActiveReminderModal via expo-speech;
            // closed/background notifications play VOICE_NOTIFICATION_SOUND from the OS.
            shouldPlaySound: false,
            shouldSetBadge: false,
          };
        },
      });
    }
    return mod;
  } catch {
    return null;
  }
}

export const notificationService = {
  async setup(): Promise<void> {
    const Notifications = getNotificationsModule();
    if (!Notifications) return;

    if (Platform.OS === 'android' && !isExpoGo) {
      try {
        await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
          name: 'Voice Task Reminders',
          importance: Notifications.AndroidImportance?.MAX ?? 5,
          sound: VOICE_NOTIFICATION_SOUND,
          enableVibrate: true,
          vibrationPattern: [0, 250, 250, 250],
        });
      } catch {
        // Ignore channel setup failures
      }
    }

    try {
      await Notifications.setNotificationCategoryAsync(REMINDER_CATEGORY_ID, [
        {
          identifier: ACTION_DONE,
          buttonTitle: 'Done',
          options: { opensAppToForeground: false },
        },
      ]);
    } catch {
      // Ignore category setup failures
    }
  },

  async hasPermission(): Promise<boolean> {
    if (Platform.OS === 'web') {
      return typeof Notification !== 'undefined' && Notification.permission === 'granted';
    }
    const Notifications = getNotificationsModule();
    if (!Notifications) return false;
    try {
      const { status } = await Notifications.getPermissionsAsync();
      return status === 'granted';
    } catch {
      return false;
    }
  },

  async requestPermission(): Promise<boolean> {
    if (Platform.OS === 'web') {
      if (typeof Notification === 'undefined') return false;
      if (Notification.permission === 'granted') return true;
      const res = await Notification.requestPermission();
      return res === 'granted';
    }
    const Notifications = getNotificationsModule();
    if (!Notifications) return false;
    try {
      const { status: existing } = await Notifications.getPermissionsAsync();
      if (existing === 'granted') return true;
      const { status } = await Notifications.requestPermissionsAsync();
      return status === 'granted';
    } catch {
      return false;
    }
  },

  showWebNotification(task: Task): void {
    if (Platform.OS !== 'web' || typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;
    try {
      new Notification(`Reminder: ${task.title}`, {
        body: `Due at ${task.deadline_time} (${task.priority.toUpperCase()} priority)`,
      });
    } catch {
      // Ignore on browsers that disallow Notification constructor
    }
  },

  async cancelTaskReminders(taskId: string): Promise<void> {
    const Notifications = getNotificationsModule();
    if (!Notifications) return;
    try {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      const matching = scheduled.filter(
        (item) => item.content.data?.taskId === taskId
      );
      await Promise.all(
        matching.map((item) =>
          Notifications.cancelScheduledNotificationAsync(item.identifier)
        )
      );
    } catch {
      // Ignore cancellation errors
    }
  },

  async scheduleTaskReminders(task: Task): Promise<void> {
    const Notifications = getNotificationsModule();
    if (!Notifications) return;
    if (!isUnfinishedStatus(task.status)) {
      return;
    }

    await this.setup();
    const granted = await this.hasPermission();
    if (!granted) return;

    const dates = computeReminderDates(task);
    for (const date of dates) {
      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `Reminder: ${task.title}`,
            body: `Due at ${task.deadline_time} (${task.priority.toUpperCase()} priority)`,
            categoryIdentifier: REMINDER_CATEGORY_ID,
            data: { taskId: task.id },
            sound: isExpoGo ? true : VOICE_NOTIFICATION_SOUND,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date,
            ...(Platform.OS === 'android' && !isExpoGo
              ? { channelId: ANDROID_CHANNEL_ID }
              : {}),
          },
        });
      } catch {
        // Ignore scheduling errors
      }
    }
  },

  async rescheduleTaskReminders(task: Task): Promise<void> {
    const Notifications = getNotificationsModule();
    if (!Notifications) return;
    await this.cancelTaskReminders(task.id);
    await this.scheduleTaskReminders(task);
  },

  async scheduleTestNotification(): Promise<void> {
    const Notifications = getNotificationsModule();
    if (!Notifications) return;
    await this.setup();
    const granted = await this.requestPermission();
    if (!granted) return;

    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'AuraTask Voice Reminder Test',
          body: 'If you see and hear this while the app is closed, background notifications work!',
          categoryIdentifier: REMINDER_CATEGORY_ID,
          sound: isExpoGo ? true : VOICE_NOTIFICATION_SOUND,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(Date.now() + 5000),
          ...(Platform.OS === 'android' && !isExpoGo
            ? { channelId: ANDROID_CHANNEL_ID }
            : {}),
        },
      });
    } catch {
      // Ignore test scheduling errors
    }
  },

  async rebuildAllReminders(tasks: Task[]): Promise<void> {
    const Notifications = getNotificationsModule();
    if (!Notifications) return;
    await this.setup();
    const granted = await this.hasPermission();
    if (!granted) return;

    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch {
      // Ignore cancel-all errors
    }

    for (const task of tasks) {
      if (isUnfinishedStatus(task.status)) {
        await this.scheduleTaskReminders(task);
      }
    }
  },
};
