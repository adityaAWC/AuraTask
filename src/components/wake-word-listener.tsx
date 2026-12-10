import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { useTasks } from '@/context/tasks-context';
import { extractWakeWordCommand } from '@/services/voiceCommandParser';
import { triggerMediumHaptic } from '@/utils/haptics';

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
  const { user, wakeWordEnabled } = useAuth();
  const { activeReminder, setPendingWakeCommand } = useTasks();
  const lastTriggerRef = useRef(0);

  // Pause passive wake-word listener while on Voice AI screen or while reminder modal is open
  // so the active mic has exclusive access without two recognizers colliding.
  const isOnVoiceTab = pathname === '/add' || pathname === '/(tabs)/add';
  const shouldListen = Boolean(
    user && wakeWordEnabled && !activeReminder && !isOnVoiceTab
  );

  useEffect(() => {
    if (!shouldListen) return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerCommand = (command: string) => {
      const now = Date.now();
      if (now - lastTriggerRef.current < 2200) return;
      lastTriggerRef.current = now;

      void triggerMediumHaptic();
      setPendingWakeCommand(command);
      router.push('/(tabs)/add');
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
        }, 900);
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
