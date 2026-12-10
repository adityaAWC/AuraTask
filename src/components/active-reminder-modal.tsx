import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, SlideInDown } from 'react-native-reanimated';

import { Button, Chip } from '@/components/ui';
import { VoiceDictationModal } from '@/components/voice-dictation-modal';
import { Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTasks } from '@/context/tasks-context';
import { useTheme } from '@/hooks/use-theme';
import { useVoiceInput } from '@/hooks/use-voice-input';
import { parseReminderReply } from '@/services/voiceCommandParser';
import { voiceService } from '@/services/voiceService';

export function ActiveReminderModal() {
  const theme = useTheme();
  const { voiceRemindersEnabled } = useAuth();
  const {
    activeReminder,
    dismissActiveReminder,
    setTaskStatus,
  } = useTasks();

  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);

  const handleVoiceReply = useCallback(
    async (transcript: string) => {
      if (!activeReminder) return;
      const parsed = parseReminderReply(transcript);

      if (parsed.action === 'done') {
        await setTaskStatus(activeReminder.id, 'done');
        if (voiceRemindersEnabled) {
          voiceService.speakText(`Great! Marked ${activeReminder.title} as done.`);
        }
        setVoiceFeedback(null);
        dismissActiveReminder();
        return;
      }

      if (parsed.action === 'dismiss') {
        setVoiceFeedback(null);
        dismissActiveReminder();
        return;
      }

      setVoiceFeedback(
        `Heard "${transcript}". Say "I have done the task" or "Dismiss".`
      );
    },
    [
      activeReminder,
      dismissActiveReminder,
      setTaskStatus,
      voiceRemindersEnabled,
    ]
  );

  const {
    isListening,
    interimText,
    showDictationFallback,
    closeDictationFallback,
    startListening,
    stopListening,
  } = useVoiceInput((text) => {
    void handleVoiceReply(text);
  });

  if (!activeReminder) return null;

  const pTheme = theme.priority[activeReminder.priority];
  const priorityLabel =
    activeReminder.priority === 'high'
      ? 'Critical'
      : activeReminder.priority.charAt(0).toUpperCase() +
        activeReminder.priority.slice(1);

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={dismissActiveReminder}>
      <View style={styles.overlay}>
        <Animated.View entering={FadeIn.duration(180)} style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={dismissActiveReminder}
          />
        </Animated.View>

        <Animated.View
          entering={SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
          style={[
            styles.card,
            Shadows.lg,
            { backgroundColor: theme.surface, borderColor: theme.primary },
          ]}>
          <View style={[styles.iconCircle, { backgroundColor: theme.primarySoft }]}>
            <Ionicons
              name={isListening ? 'mic' : voiceRemindersEnabled ? 'volume-high' : 'notifications'}
              size={30}
              color={isListening ? theme.error : theme.primary}
            />
          </View>

          <View style={styles.headerRow}>
            <Chip
              label="REMINDER"
              color={theme.primary}
              backgroundColor={theme.primarySoft}
            />
            <Chip
              label={`${priorityLabel} Priority`}
              color={pTheme.color}
              backgroundColor={pTheme.bg}
              borderColor={pTheme.border}
            />
          </View>

          <Text style={[Typography.subtitle, styles.center, { color: theme.text }]}>
            {activeReminder.title}
          </Text>

          <Text style={[Typography.body, styles.center, { color: theme.textSecondary }]}>
            Due at {activeReminder.deadline_time}
            {voiceRemindersEnabled
              ? ' • Say "I have done it" or "Dismiss"'
              : ''}
          </Text>

          {interimText ? (
            <Text style={[Typography.caption, { color: theme.primary }]}>
              Hearing: “{interimText}”
            </Text>
          ) : null}

          {voiceFeedback ? (
            <Text style={[Typography.caption, styles.center, { color: theme.warning }]}>
              {voiceFeedback}
            </Text>
          ) : null}

          <View style={styles.actions}>
            <Button
              title={isListening ? 'Listening... (Tap to Stop)' : 'Speak Reply'}
              variant={isListening ? 'danger' : 'primary'}
              onPress={() => {
                if (isListening) {
                  stopListening();
                } else {
                  voiceService.stop();
                  startListening();
                }
              }}
              fullWidth
              icon={
                <Ionicons
                  name={isListening ? 'stop' : 'mic'}
                  size={18}
                  color={isListening ? theme.error : '#FFFFFF'}
                />
              }
            />

            <View style={styles.quickVoiceRow}>
              <Chip
                label="“I have done the task”"
                onPress={() => void handleVoiceReply('I have done the task')}
              />
            </View>

            <Button
              title="Dismiss"
              variant="ghost"
              onPress={dismissActiveReminder}
              fullWidth
            />
          </View>
        </Animated.View>
      </View>

      <VoiceDictationModal
        visible={showDictationFallback}
        title="Speak Reminder Reply"
        subtitle='Tap your keyboard mic and say "I have done the task" or "Dismiss".'
        quickPhrases={[
          'I have done the task',
          'Dismiss',
        ]}
        onSubmit={(text) => void handleVoiceReply(text)}
        onClose={closeDictationFallback}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: Radius.xl,
    borderWidth: 1.5,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  quickVoiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
});
