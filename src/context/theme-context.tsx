import { createContext, ReactNode, useContext, useEffect, useState } from 'react';

import { getSecureItem, setSecureItem } from '@/services/storage';
import { ThemePreference } from '@/types';

const THEME_STORAGE_KEY = 'todo_reminder_theme_pref';

type ThemeContextValue = {
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'system',
  setPreference: async () => {},
});

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    getSecureItem(THEME_STORAGE_KEY).then((stored) => {
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        setPreferenceState(stored);
      }
    });
  }, []);

  const setPreference = async (pref: ThemePreference) => {
    setPreferenceState(pref);
    await setSecureItem(THEME_STORAGE_KEY, pref);
  };

  return (
    <ThemeContext.Provider value={{ preference, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemePreference() {
  return useContext(ThemeContext);
}
