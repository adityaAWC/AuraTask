import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Button, Card, Chip, Input } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTasks } from '@/context/tasks-context';
import { useThemePreference } from '@/context/theme-context';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';
import { aiService } from '@/services/aiService';
import { ThemePreference } from '@/types';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { contentMaxWidth, horizontalPadding } = useResponsive();
  const {
    user,
    voiceRemindersEnabled,
    wakeWordEnabled,
    setVoiceRemindersEnabled,
    setWakeWordEnabled,
    logout,
  } = useAuth();
  const { triggerTestReminder } = useTasks();
  const { preference, setPreference } = useThemePreference();

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [keyStatusMsg, setKeyStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    void aiService.loadUserApiKey().then((saved) => {
      if (saved) {
        setApiKeyInput(saved);
        setHasSavedKey(true);
      }
    });
  }, []);

  const handleSaveApiKey = async () => {
    const trimmed = apiKeyInput.trim();
    await aiService.setUserApiKey(trimmed);
    setHasSavedKey(Boolean(trimmed));
    setKeyStatusMsg(
      trimmed
        ? 'Gemini API key saved! If the free-tier limit is reached, VoiceCue automatically switches to offline AI.'
        : 'Key cleared. Using built-in offline AI.'
    );
  };

  const handleClearApiKey = async () => {
    setApiKeyInput('');
    await aiService.setUserApiKey('');
    setHasSavedKey(false);
    setKeyStatusMsg('Key cleared. Using built-in offline AI.');
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <ScrollView
        style={[styles.scroll, { maxWidth: contentMaxWidth }]}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.topHeader}>
          <Pressable
            onPress={() => router.replace('/(tabs)/add')}
            style={[
              styles.backBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Back to Voice AI">
            <Ionicons name="arrow-back" size={20} color={theme.text} />
          </Pressable>
          <Text style={[Typography.title, { color: theme.text }]}>Settings</Text>
        </View>

        {/* Profile Card */}
        <Card style={styles.profileCard}>
          <Avatar name={user?.name ?? 'User'} uri={user?.avatarUrl} size={52} />
          <View style={styles.profileInfo}>
            <Text style={[Typography.subtitle, { color: theme.text }]}>
              {user?.name ?? 'User'}
            </Text>
            <Text style={[Typography.caption, { color: theme.textSecondary }]}>
              Personal Voice Profile
            </Text>
          </View>
        </Card>

        {/* Appearance / Theme Toggle */}
        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="color-palette-outline" size={20} color={theme.primary} />
            <Text style={[Typography.bodySemiBold, { color: theme.text }]}>
              Appearance
            </Text>
          </View>
          <View style={styles.chipRow}>
            {THEME_OPTIONS.map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                selected={preference === opt.value}
                onPress={() => void setPreference(opt.value)}
              />
            ))}
          </View>
        </Card>

        {/* Voice & Reminders */}
        <Card style={styles.sectionCard}>
          <View style={styles.telegramHeader}>
            <View style={styles.sectionHeader}>
              <Ionicons name="volume-high-outline" size={20} color={theme.primary} />
              <Text style={[Typography.bodySemiBold, { color: theme.text }]}>
                Voice Reminders
              </Text>
            </View>
            <Switch
              value={voiceRemindersEnabled}
              onValueChange={(val) => void setVoiceRemindersEnabled(val)}
              trackColor={{ false: theme.border, true: theme.primary }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Toggle voice reminders"
            />
          </View>
          <Text style={[Typography.caption, { color: theme.textSecondary }]}>
            Speaks task reminders aloud when a reminder alert fires.
          </Text>

          <View style={styles.telegramHeader}>
            <View style={styles.sectionHeader}>
              <Ionicons name="ear-outline" size={20} color={theme.primary} />
              <Text style={[Typography.bodySemiBold, { color: theme.text }]}>
                Wake Word (“Hello App”)
              </Text>
            </View>
            <Switch
              value={wakeWordEnabled}
              onValueChange={(val) => void setWakeWordEnabled(val)}
              trackColor={{ false: theme.border, true: theme.primary }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Toggle Hello App wake word"
            />
          </View>
          <Text style={[Typography.caption, { color: theme.textSecondary }]}>
            Say “Hello App, add task buy milk tomorrow at 5 pm” in one breath on Chrome/Edge Web or Dev/Production builds.
          </Text>

          <Button
            title="Test Voice & Reminder Alert"
            variant="secondary"
            onPress={triggerTestReminder}
            icon={<Ionicons name="notifications-outline" size={16} color={theme.text} />}
          />
        </Card>

        {/* Bring Your Own Key (Gemini AI) */}
        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="key-outline" size={20} color={theme.primary} />
            <Text style={[Typography.bodySemiBold, { color: theme.text }]}>
              Bring Your Own Key (Gemini AI)
            </Text>
          </View>
          <Text style={[Typography.caption, { color: theme.textSecondary }]}>
            {hasSavedKey
              ? 'Status: Using your Gemini API key (with automatic offline fallback if free-tier quota is reached).'
              : 'Status: Using built-in offline AI. Add a free Gemini key for enhanced natural-language understanding.'}
          </Text>
          <Input
            value={apiKeyInput}
            onChangeText={(text) => {
              setApiKeyInput(text);
              if (keyStatusMsg) setKeyStatusMsg(null);
            }}
            placeholder="Paste your Gemini API key (AIza...)"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <View style={styles.chipRow}>
            <Button
              title="Save Key"
              onPress={() => void handleSaveApiKey()}
            />
            {hasSavedKey && (
              <Button
                title="Clear Key"
                variant="outline"
                onPress={() => void handleClearApiKey()}
              />
            )}
          </View>
          {keyStatusMsg ? (
            <Text style={[Typography.caption, { color: theme.success }]}>
              {keyStatusMsg}
            </Text>
          ) : null}
          <View style={[styles.guideBox, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
            <Text style={[Typography.caption, { color: theme.text, fontWeight: '600' }]}>
              How to get a free Gemini API key:
            </Text>
            <Text style={[Typography.caption, { color: theme.textSecondary }]}>
              1. Open aistudio.google.com/apikey{'\n'}
              2. Sign in with Google and tap “Create API key”{'\n'}
              3. Copy the key, paste it above, and tap Save Key{'\n'}
              4. If your free-tier limit is ever reached, VoiceCue automatically switches to the built-in offline AI.
            </Text>
          </View>
        </Card>

        {/* Utilities & Logout */}
        <View style={styles.actions}>
          <Button
            title="Change Name"
            variant="outline"
            onPress={handleLogout}
            fullWidth
            icon={<Ionicons name="person-outline" size={18} color={theme.text} />}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    alignItems: 'center',
  },
  scroll: {
    flex: 1,
    width: '100%',
    minHeight: 0,
  },
  content: {
    paddingVertical: Spacing.xl,
    gap: Spacing.base,
    paddingBottom: Spacing.xxxl,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.base,
  },
  profileInfo: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  sectionCard: {
    gap: Spacing.md,
  },
  sectionHeader: {
    flex: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  telegramHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  voicePickerBlock: {
    gap: Spacing.xs,
  },
  actions: {
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  guideBox: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 4,
  },
});
