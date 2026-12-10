import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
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
  start: (options: { lang: string; interimResults: boolean }) => void;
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

export function useVoiceInput(onFinalTranscript: (text: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showDictationFallback, setShowDictationFallback] = useState(false);

  const webRecognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const onResultRef = useRef(onFinalTranscript);

  useEffect(() => {
    onResultRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const nativeModule = getNativeSpeechModule();
  const webRecognitionCtor = getWebSpeechRecognition();
  const isSupported = Boolean(nativeModule || webRecognitionCtor);

  const stopListening = useCallback(() => {
    try {
      webRecognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    try {
      nativeModule?.stop();
    } catch {
      // Ignore
    }
    setIsListening(false);
    setError(null);
  }, [nativeModule]);

  const startListening = useCallback(async () => {
    setError(null);
    setInterimText('');

    // 1. Native dev/production build (expo-speech-recognition)
    if (nativeModule) {
      try {
        const perm = await nativeModule.requestPermissionsAsync();
        if (!perm.granted) {
          setError('Microphone permission denied. Please enable it in Settings.');
          return;
        }
        setIsListening(true);
        nativeModule.start({ lang: 'en-US', interimResults: true });
        return;
      } catch {
        setIsListening(false);
        setShowDictationFallback(true);
        return;
      }
    }

    // 2. Web Speech API (Chrome / Edge / Safari)
    if (webRecognitionCtor) {
      try {
        const rec = new webRecognitionCtor();
        rec.lang = 'en-US';
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        rec.continuous = false;

        rec.onresult = (event) => {
          const lastIdx = event.results.length - 1;
          if (lastIdx < 0) return;
          const resultItem = event.results[lastIdx] as ArrayLike<{ transcript: string }> & {
            isFinal?: boolean;
          };
          const text = resultItem[0]?.transcript ?? '';
          setInterimText(text);
          if (resultItem.isFinal && text.trim()) {
            setIsListening(false);
            onResultRef.current(text.trim());
          }
        };

        rec.onerror = (event) => {
          setIsListening(false);
          if (event.error === 'not-allowed') {
            setError('Microphone permission denied. Allow mic access or use quick phrases.');
          } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
            setError(`Voice input error: ${event.error}`);
          }
        };

        rec.onend = () => {
          setIsListening(false);
        };

        webRecognitionRef.current = rec;
        setIsListening(true);
        rec.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    // 3. Expo Go / unsupported browser fallback: open phone keyboard dictation modal
    setShowDictationFallback(true);
  }, [nativeModule, webRecognitionCtor]);

  // Subscribe to native speech events when running in dev/prod build
  useEffect(() => {
    if (!nativeModule) return;

    const resultSub = nativeModule.addListener('result', (raw) => {
      const evt = raw as {
        isFinal?: boolean;
        results?: { transcript?: string }[];
      };
      const transcript = evt.results?.[0]?.transcript ?? '';
      setInterimText(transcript);
      if (evt.isFinal && transcript.trim()) {
        setIsListening(false);
        onResultRef.current(transcript.trim());
      }
    });

    const errorSub = nativeModule.addListener('error', (raw) => {
      const evt = raw as { message?: string };
      setIsListening(false);
      setError(evt.message || 'Could not recognize speech.');
    });

    const endSub = nativeModule.addListener('end', () => {
      setIsListening(false);
    });

    return () => {
      resultSub.remove();
      errorSub.remove();
      endSub.remove();
    };
  }, [nativeModule]);

  useEffect(() => {
    return () => {
      try {
        webRecognitionRef.current?.stop();
        nativeModule?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [nativeModule]);

  return {
    isSupported,
    isListening,
    interimText,
    error,
    showDictationFallback,
    closeDictationFallback: () => setShowDictationFallback(false),
    startListening: () => void startListening(),
    stopListening,
  };
}
