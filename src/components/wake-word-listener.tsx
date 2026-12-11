import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { useTasks } from '@/context/tasks-context';
import { useVoiceActions } from '@/hooks/use-voice-actions';
import { extractWakeWordCommand } from '@/services/voiceCommandParser';
import { voiceService } from '@/services/voiceService';
import { triggerMediumHaptic } from '@/utils/haptics';
import { micState, useMicBusy } from '@/utils/mic-state';
import { showVoiceToast } from '@/utils/voice-toast';

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

type NativeSpeechSubscription = { remove: () => void };

type NativeSpeechModule = {
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  start: (options: {
    lang: string;
    interimResults: boolean;
    continuous?: boolean;
  }) => void;
  stop: () => void;
  addListener: (
    eventName: 'result' | 'error' | 'end',
    listener: (event: unknown) => void
  ) => NativeSpeechSubscription;
};

function getWebSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function getNativeSpeechModule(): NativeSpeechModule | null {
  if (Platform.OS === 'web') return null;
  if (Constants.executionEnvironment === 'storeClient') return null;
  try {
    return requireOptionalNativeModule<NativeSpeechModule>('ExpoSpeechRecognition');
  } catch {
    return null;
  }
}

export function WakeWordListener() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, wakeWordEnabled, voiceRemindersEnabled } = useAuth();
  const { activeReminder, setPendingWakeCommand } = useTasks();
  const { runCommand } = useVoiceActions();
  const micBusy = useMicBusy();
  const lastTriggerRef = useRef(0);

  const isOnVoiceTab = pathname === '/add' || pathname === '/(tabs)/add';

  // Refs keep the long-lived listening effect pointed at the latest values
  const onVoiceRef = useRef(isOnVoiceTab);
  const runCommandRef = useRef(runCommand);
  const speakRef = useRef(voiceRemindersEnabled);
  const inPlaceRef = useRef(false);

  useEffect(() => {
    onVoiceRef.current = isOnVoiceTab;
    runCommandRef.current = runCommand;
    speakRef.current = voiceRemindersEnabled;
  }, [isOnVoiceTab, runCommand, voiceRemindersEnabled]);

  // Listen on every screen, except while the voice screen is using the mic,
  // a command is being run, or a reminder is showing
  const eligible = Boolean(user && wakeWordEnabled && !activeReminder && !micBusy);

  // Short settle delay so two recognizers never start at the same moment
  const [shouldListen, setShouldListen] = useState(false);
  useEffect(() => {
    if (!eligible) {
      setShouldListen(false);
      return;
    }
    const t = setTimeout(() => setShouldListen(true), 1200);
    return () => clearTimeout(t);
  }, [eligible]);

  useEffect(() => {
    if (!shouldListen) return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const releaseMic = () => {
      if (!inPlaceRef.current) return;
      inPlaceRef.current = false;
      micState.set(false);
    };

    const runInPlace = async (command: string) => {
      inPlaceRef.current = true;
      micState.set(true); // pause the passive listener while we work and speak
      try {
        const result = await runCommandRef.current(command);
        showVoiceToast(result.text);
        if (speakRef.current) {
          voiceService.speakText(result.text, undefined, releaseMic);
          setTimeout(releaseMic, 15000); // safety: never leave the mic paused
        } else {
          releaseMic();
        }
      } catch {
        showVoiceToast('Sorry, I could not do that. Please try again.');
        releaseMic();
      }
    };

    const triggerCommand = (command: string) => {
      const now = Date.now();
      if (now - lastTriggerRef.current < 2200) return;
      lastTriggerRef.current = now;

      void triggerMediumHaptic();

      const text = command.trim();

      // Already on the voice screen: it handles the command itself
      if (onVoiceRef.current) {
        setPendingWakeCommand(command);
        return;
      }

      // Only the wake word was said: open the orb screen and listen
      if (!text) {
        setPendingWakeCommand('');
        router.push('/(tabs)/add');
        return;
      }

      // A full command on any other screen: do it right here
      void runInPlace(text);
    };

    const handleTranscript = (transcript: string, isFinal: boolean) => {
      const parsed = extractWakeWordCommand(transcript);
      if (!parsed.matched) return;

      if (debounceTimer) clearTimeout(debounceTimer);

      if (isFinal) {
        triggerCommand(parsed.command);
      } else {
        // Wait briefly for the user to finish their one-breath command
        debounceTimer = setTimeout(() => {
          triggerCommand(parsed.command);
        }, parsed.command ? 1400 : 1600);
      }
    };

    const nativeModule = getNativeSpeechModule();
    const WebRec = getWebSpeechRecognition();

    // 1. Native dev/production build continuous listener
    if (nativeModule) {
      let stopped = false;

      const resultSub = nativeModule.addListener('result', (raw) => {
        const evt = raw as {
          isFinal?: boolean;
          results?: { transcript?: string }[];
        };
        const transcript = evt.results?.[0]?.transcript ?? '';
        if (transcript) {
          handleTranscript(transcript, Boolean(evt.isFinal));
        }
      });

      const endSub = nativeModule.addListener('end', () => {
        if (!stopped) {
          try {
            nativeModule.start({
              lang: 'en-US',
              interimResults: true,
              continuous: true,
            });
          } catch {
            // Ignore restart errors
          }
        }
      });

      void nativeModule.requestPermissionsAsync().then((perm) => {
        if (perm.granted && !stopped) {
          try {
            nativeModule.start({
              lang: 'en-US',
              interimResults: true,
              continuous: true,
            });
          } catch {
            // Ignore start errors
          }
        }
      });

      return () => {
        stopped = true;
        if (debounceTimer) clearTimeout(debounceTimer);
        resultSub.remove();
        endSub.remove();
        try {
          nativeModule.stop();
        } catch {
          // Ignore
        }
      };
    }

    // 2. Web Speech API continuous listener (Chrome / Edge)
    if (WebRec) {
      let stopped = false;
      const rec = new WebRec();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = true;

      rec.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        if (lastIdx < 0) return;
        const item = event.results[lastIdx] as ArrayLike<{ transcript: string }> & {
          isFinal?: boolean;
        };
        const transcript = item[0]?.transcript ?? '';
        if (transcript) {
          handleTranscript(transcript, Boolean(item.isFinal));
        }
      };

      rec.onend = () => {
        if (!stopped) {
          setTimeout(() => {
            if (stopped) return;
            try {
              rec.start();
            } catch {
              // Ignore restart errors
            }
          }, 250);
        }
      };

      rec.onerror = () => {
        // Ignore transient mic errors in passive mode
      };

      try {
        rec.start();
      } catch {
        // Ignore if browser requires user gesture first
      }

      return () => {
        stopped = true;
        if (debounceTimer) clearTimeout(debounceTimer);
        try {
          rec.stop();
        } catch {
          // Ignore
        }
      };
    }

    return undefined;
  }, [router, setPendingWakeCommand, shouldListen]);

  return null;
}