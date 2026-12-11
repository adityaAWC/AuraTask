import { VoiceToast } from '@/components/voice-toast';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavThemeProvider,
  useRouter,
  useSegments,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { ActiveReminderModal } from '@/components/active-reminder-modal';
import { AnimatedSplash } from '@/components/animated-splash';
import { WakeWordListener } from '@/components/wake-word-listener';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { TasksProvider } from '@/context/tasks-context';
import { AppThemeProvider } from '@/context/theme-context';
import { useIsDark, useTheme } from '@/hooks/use-theme';

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { user, isLoading, hasSeenOnboarding } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const theme = useTheme();
  const isDark = useIsDark();

  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    if (fontsLoaded && !isLoading) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, isLoading]);

  useEffect(() => {
    if (!fontsLoaded || isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inTabsGroup = segments[0] === '(tabs)';

    if (!user) {
      if (!inAuthGroup) {
        router.replace(
          hasSeenOnboarding ? '/(auth)/login' : '/(auth)/onboarding'
        );
      }
    } else if (!inTabsGroup) {
      router.replace('/(tabs)/add');
    }
  }, [fontsLoaded, hasSeenOnboarding, isLoading, router, segments, user]);

  if (!fontsLoaded || isLoading) {
    return null;
  }

  return (
    <NavThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
      </Stack>
      <ActiveReminderModal />
      <WakeWordListener />
      <VoiceToast />
      {showSplash && <AnimatedSplash onFinish={() => setShowSplash(false)} />}
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <AuthProvider>
        <TasksProvider>
          <RootNavigator />
        </TasksProvider>
      </AuthProvider>
    </AppThemeProvider>
  );
}
