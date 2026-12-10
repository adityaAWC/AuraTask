import { createContext, ReactNode, useContext, useEffect, useState } from 'react';

import { deleteSecureItem, getSecureItem, setSecureItem } from '@/services/storage';
import { voiceService } from '@/services/voiceService';
import { AuthUser } from '@/types';

const SESSION_KEY = 'todo_reminder_session_v1';
const ONBOARDING_KEY = 'todo_reminder_onboarding_seen_v1';
const VOICE_REMINDERS_KEY = 'todo_reminder_voice_enabled_v1';
const VOICE_ID_KEY = 'todo_reminder_voice_id_v1';
const WAKE_WORD_KEY = 'todo_reminder_wake_word_v1';

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  hasSeenOnboarding: boolean;
  voiceRemindersEnabled: boolean;
  wakeWordEnabled: boolean;
  selectedVoiceId: string | null;
  signInWithUser: (user: AuthUser) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  resetOnboarding: () => Promise<void>;
  setVoiceRemindersEnabled: (enabled: boolean) => Promise<void>;
  setWakeWordEnabled: (enabled: boolean) => Promise<void>;
  setSelectedVoiceId: (voiceId: string | null) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(false);
  const [voiceRemindersEnabled, setVoiceRemindersState] = useState(true);
  const [wakeWordEnabled, setWakeWordState] = useState(false);
  const [selectedVoiceId, setSelectedVoiceIdState] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const [
          sessionRaw,
          onboardingRaw,
          voiceRaw,
          wakeRaw,
          voiceIdRaw,
        ] = await Promise.all([
          getSecureItem(SESSION_KEY),
          getSecureItem(ONBOARDING_KEY),
          getSecureItem(VOICE_REMINDERS_KEY),
          getSecureItem(WAKE_WORD_KEY),
          getSecureItem(VOICE_ID_KEY),
        ]);

        if (!active) return;

        if (sessionRaw) {
          setUser(JSON.parse(sessionRaw) as AuthUser);
        }
        if (onboardingRaw === 'true') {
          setHasSeenOnboarding(true);
        }
        if (voiceRaw !== null) {
          setVoiceRemindersState(voiceRaw === 'true');
        }
        if (wakeRaw !== null) {
          setWakeWordState(wakeRaw === 'true');
        }
        if (voiceIdRaw) {
          setSelectedVoiceIdState(voiceIdRaw);
          voiceService.setPreferredVoice(voiceIdRaw);
        }
      } catch {
        // Ignore corrupt stored state
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const signInWithUser = async (nextUser: AuthUser) => {
    setUser(nextUser);
    setHasSeenOnboarding(true);
    await Promise.all([
      setSecureItem(SESSION_KEY, JSON.stringify(nextUser)),
      setSecureItem(ONBOARDING_KEY, 'true'),
    ]);
  };

  const completeOnboarding = async () => {
    setHasSeenOnboarding(true);
    await setSecureItem(ONBOARDING_KEY, 'true');
  };

  const resetOnboarding = async () => {
    setHasSeenOnboarding(false);
    await deleteSecureItem(ONBOARDING_KEY);
  };

  const setVoiceRemindersEnabled = async (enabled: boolean) => {
    setVoiceRemindersState(enabled);
    await setSecureItem(VOICE_REMINDERS_KEY, String(enabled));
  };

  const setWakeWordEnabled = async (enabled: boolean) => {
    setWakeWordState(enabled);
    await setSecureItem(WAKE_WORD_KEY, String(enabled));
  };

  const setSelectedVoiceId = async (voiceId: string | null) => {
    setSelectedVoiceIdState(voiceId);
    voiceService.setPreferredVoice(voiceId);
    if (voiceId) {
      await setSecureItem(VOICE_ID_KEY, voiceId);
    } else {
      await deleteSecureItem(VOICE_ID_KEY);
    }
  };

  const logout = async () => {
    setUser(null);
    await deleteSecureItem(SESSION_KEY);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        hasSeenOnboarding,
        voiceRemindersEnabled,
        wakeWordEnabled,
        selectedVoiceId,
        signInWithUser,
        completeOnboarding,
        resetOnboarding,
        setVoiceRemindersEnabled,
        setWakeWordEnabled,
        setSelectedVoiceId,
        logout,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
