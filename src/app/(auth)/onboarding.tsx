import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ComponentProps, useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';
import { triggerLightHaptic } from '@/utils/haptics';

type Slide = {
  id: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  accent: string;
  title: string;
  description: string;
};

const SLIDES: Slide[] = [
  {
    id: 'add-tasks',
    icon: 'add-circle',
    accent: '#4F46E5',
    title: 'Capture tasks in seconds',
    description:
      'Add tasks with notes and keep everything organized in one calm, distraction-free workspace.',
  },
  {
    id: 'priority-deadlines',
    icon: 'flag',
    accent: '#EF4444',
    title: 'Set priority & deadlines',
    description:
      'Color-coded High, Medium, and Low priorities ensure your most important work always stands out.',
  },
  {
    id: 'get-reminded',
    icon: 'notifications',
    accent: '#F59E0B',
    title: 'Get reminded on time',
    description:
      'Choose flexible reminder intervals — 5m, 15m, 30m, or 1 hour before any deadline.',
  },
  {
    id: 'extend-tomorrow',
    icon: 'calendar',
    accent: '#10B981',
    title: 'Extend to tomorrow',
    description:
      'Plans change. Reschedule any pending task to tomorrow with a single tap and zero guilt.',
  },
];

export default function OnboardingScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { width, contentMaxWidth, horizontalPadding, isShortScreen } = useResponsive();
  const { completeOnboarding } = useAuth();
  const listRef = useRef<FlatList<Slide>>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const slideWidth = Math.min(width, contentMaxWidth);

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / slideWidth);
    setActiveIndex(Math.max(0, Math.min(SLIDES.length - 1, idx)));
  };

  const handleSkip = async () => {
    void triggerLightHaptic();
    await completeOnboarding();
    router.replace('/(auth)/login');
  };

  const handleNext = async () => {
    void triggerLightHaptic();
    if (activeIndex < SLIDES.length - 1) {
      const next = activeIndex + 1;
      listRef.current?.scrollToIndex({ index: next, animated: true });
      setActiveIndex(next);
    } else {
      await completeOnboarding();
      router.replace('/(auth)/login');
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
        {/* Top bar */}
        <View style={[styles.topBar, { paddingHorizontal: horizontalPadding }]}>
          <View />
          <Pressable
            onPress={handleSkip}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Skip onboarding">
            <Text style={[Typography.bodyMedium, { color: theme.textSecondary }]}>
              Skip
            </Text>
          </Pressable>
        </View>

        {/* Carousel */}
        <FlatList
          key={Math.round(slideWidth)}
          ref={listRef}
          data={SLIDES}
          keyExtractor={(item) => item.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={handleScrollEnd}
          onMomentumScrollEnd={handleScrollEnd}
          initialScrollIndex={activeIndex}
          getItemLayout={(_, index) => ({
            length: slideWidth,
            offset: slideWidth * index,
            index,
          })}
          renderItem={({ item }) => (
            <View style={[styles.slide, { width: slideWidth }]}>
              <Animated.View
                entering={FadeInDown.duration(400)}
                style={[
                  styles.iconBox,
                  isShortScreen && styles.iconBoxCompact,
                  { backgroundColor: `${item.accent}1A` },
                ]}>
                <Ionicons
                  name={item.icon}
                  size={isShortScreen ? 42 : 56}
                  color={item.accent}
                />
              </Animated.View>
              <Text style={[Typography.title, styles.slideTitle, { color: theme.text }]}>
                {item.title}
              </Text>
              <Text
                style={[
                  Typography.body,
                  styles.slideDesc,
                  { color: theme.textSecondary },
                ]}>
                {item.description}
              </Text>
            </View>
          )}
        />

        {/* Progress Dots */}
        <View style={styles.dotsRow}>
          {SLIDES.map((slide, index) => {
            const isActive = index === activeIndex;
            return (
              <View
                key={slide.id}
                style={[
                  styles.dot,
                  {
                    width: isActive ? 24 : 8,
                    backgroundColor: isActive ? theme.primary : theme.border,
                  },
                ]}
              />
            );
          })}
        </View>

        {/* Bottom Actions */}
        <View style={[styles.actions, { paddingHorizontal: horizontalPadding }]}>
          <Button
            title={activeIndex === SLIDES.length - 1 ? 'Get Started' : 'Next'}
            onPress={handleNext}
            fullWidth
            rightIcon={
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            }
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    alignItems: 'center',
  },
  container: {
    flex: 1,
    width: '100%',
    justifyContent: 'space-between',
    paddingBottom: Spacing.xl,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
  },
  slide: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.base,
  },
  iconBox: {
    width: 120,
    height: 120,
    borderRadius: Radius.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  iconBoxCompact: {
    width: 92,
    height: 92,
    borderRadius: Radius.xl,
  },
  slideTitle: {
    textAlign: 'center',
  },
  slideDesc: {
    textAlign: 'center',
    maxWidth: 320,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  dot: {
    height: 8,
    borderRadius: Radius.full,
  },
  actions: {
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
});
