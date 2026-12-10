import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

import { Task } from '@/types';

let preferredVoiceId: string | null = null;

function formatTimeSpoken(time24: string): string {
  const [hhStr, mmStr] = time24.split(':');
  const hh = Number(hhStr ?? 9);
  const mm = mmStr ?? '00';
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return mm === '00' ? `${hour12} ${suffix}` : `${hour12}:${mm} ${suffix}`;
}

export const voiceService = {
  setPreferredVoice(voiceId: string | null): void {
    preferredVoiceId = voiceId;
  },

  async getAvailableVoices(): Promise<Speech.Voice[]> {
    try {
      const voices = await Speech.getAvailableVoicesAsync();
      const english = voices.filter((v) =>
        v.language.toLowerCase().startsWith('en')
      );
      return (english.length > 0 ? english : voices).slice(0, 10);
    } catch {
      return [];
    }
  },

  speakReminder(task: Task): void {
    const timeText = formatTimeSpoken(task.deadline_time);
    const message = `Reminder: ${task.title}. Due at ${timeText}. ${task.priority} priority.`;
    this.speakText(message);
  },

  speakText(
    message: string,
    overrideVoiceId?: string | null,
    onDone?: () => void
  ): void {
    try {
      Speech.stop();
      const voiceToUse =
        overrideVoiceId !== undefined ? overrideVoiceId : preferredVoiceId;
      Speech.speak(message, {
        language: 'en-US',
        pitch: 1.0,
        rate: Platform.OS === 'web' ? 1.0 : 0.96,
        ...(voiceToUse ? { voice: voiceToUse } : {}),
        ...(onDone ? { onDone } : {}),
      });
    } catch {
      onDone?.();
    }
  },

  stop(): void {
    try {
      Speech.stop();
    } catch {
      // Ignore
    }
  },
};
