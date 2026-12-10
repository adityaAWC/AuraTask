import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AppLogo } from '@/components/app-logo';
import { Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function AnimatedSplash({ onFinish }: { onFinish: () => void }) {
  const theme = useTheme();
  const scale = useSharedValue(0.86);

  useEffect(() => {
    scale.value = withTiming(1, {
      duration: 550,
      easing: Easing.out(Easing.cubic),
    });

    const timer = setTimeout(() => {
      onFinish();
    }, 1150);

    return () => clearTimeout(timer);
  }, [onFinish, scale]);

  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(260)}
      style={[styles.container, { backgroundColor: theme.background }]}>
      <Animated.View style={[styles.center, logoStyle]}>
        <AppLogo size={96} />
        <View style={styles.textBlock}>
          <Text style={[Typography.display, { color: theme.text }]}>VoiceCue</Text>
          <Text style={[Typography.caption, { color: theme.textSecondary }]}>
            Your Voice-First Task Assistant
          </Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    gap: Spacing.lg,
  },
  textBlock: {
    alignItems: 'center',
    gap: 4,
  },
});
