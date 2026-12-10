import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppLogo } from '@/components/app-logo';
import { Button, Card, Input } from '@/components/ui';
import { Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';

export default function NameSetupScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { authFormMaxWidth, horizontalPadding } = useResponsive();
  const { signInWithUser } = useAuth();

  const [name, setName] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  const handleContinue = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter your name.');
      return;
    }

    setSaving(true);
    try {
      await signInWithUser({
        id: 'local-user',
        name: trimmed,
        email: '',
        provider: 'guest',
      });
      router.replace('/(tabs)/add');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardWrap}>
        <ScrollView
          style={[styles.scroll, { maxWidth: authFormMaxWidth }]}
          contentContainerStyle={[
            styles.content,
            { paddingHorizontal: horizontalPadding },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeInDown.duration(300)} style={styles.hero}>
            <AppLogo size={76} />
            <Text style={[Typography.title, styles.title, { color: theme.text }]}>
              By which name should I call you?
            </Text>
            <Text style={[Typography.body, styles.subtitle, { color: theme.textSecondary }]}>
              I’ll use this name to greet you and personalize your reminders.
            </Text>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(80).duration(300)}>
            <Card style={styles.card}>
              <Input
                autoFocus
                label="Your Name"
                placeholder="e.g. Alex"
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  if (error) setError(undefined);
                }}
                onSubmitEditing={() => void handleContinue()}
                returnKeyType="done"
                autoCapitalize="words"
                error={error}
                leftIcon={
                  <Ionicons name="person-outline" size={18} color={theme.textMuted} />
                }
              />

              <Button
                title="Continue"
                onPress={() => void handleContinue()}
                loading={saving}
                fullWidth
                rightIcon={
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                }
              />
            </Card>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    alignItems: 'center',
  },
  keyboardWrap: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  scroll: {
    width: '100%',
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: Spacing.xxxl,
    gap: Spacing.xl,
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    maxWidth: 300,
  },
  card: {
    gap: Spacing.base,
  },
});
