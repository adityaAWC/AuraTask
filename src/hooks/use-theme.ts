import { useColorScheme } from 'react-native';

import { AppTheme, Colors } from '@/constants/theme';
import { useThemePreference } from '@/context/theme-context';

export function useTheme(): AppTheme {
  const systemScheme = useColorScheme();
  const { preference } = useThemePreference();

  const resolved =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  return Colors[resolved];
}

export function useIsDark(): boolean {
  const systemScheme = useColorScheme();
  const { preference } = useThemePreference();
  return preference === 'system' ? systemScheme === 'dark' : preference === 'dark';
}
