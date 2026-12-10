import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Button, Chip, Input } from '@/components/ui';
import { Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type VoiceDictationModalProps = {
  visible: boolean;
  title?: string;
  subtitle?: string;
  quickPhrases?: string[];
  onSubmit: (text: string) => void;
  onClose: () => void;
};

export function VoiceDictationModal({
  visible,
  title = 'Speak via Phone Mic',
  subtitle = 'Tap the Microphone icon on your phone keyboard to dictate your voice command.',
  quickPhrases = [],
  onSubmit,
  onClose,
}: VoiceDictationModalProps) {
  const theme = useTheme();
  const [text, setText] = useState('');

  if (!visible) return null;

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');
    onClose();
    onSubmit(trimmed);
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}>
        <Animated.View entering={FadeIn.duration(180)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View
          entering={FadeInDown.duration(240).springify().damping(18)}
          style={[
            styles.card,
            Shadows.lg,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={[styles.micBadge, { backgroundColor: theme.primarySoft }]}>
                <Ionicons name="mic" size={18} color={theme.primary} />
              </View>
              <Text style={[Typography.subtitle, { color: theme.text }]}>
                {title}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close voice dictation">
              <Ionicons name="close" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          <Text style={[Typography.caption, { color: theme.textSecondary }]}>
            {subtitle}
          </Text>

          <Input
            autoFocus
            value={text}
            onChangeText={setText}
            onSubmitEditing={handleSend}
            returnKeyType="send"
            placeholder="Tap keyboard mic and speak..."
            leftIcon={<Ionicons name="mic-outline" size={18} color={theme.primary} />}
          />

          {quickPhrases.length > 0 && (
            <View style={styles.chipsWrap}>
              {quickPhrases.map((phrase) => (
                <Chip
                  key={phrase}
                  label={phrase}
                  onPress={() => {
                    setText('');
                    onClose();
                    onSubmit(phrase);
                  }}
                />
              ))}
            </View>
          )}

          <Button
            title="Send Voice Command"
            onPress={handleSend}
            disabled={!text.trim()}
            fullWidth
            icon={<Ionicons name="send" size={16} color="#FFFFFF" />}
          />
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  micBadge: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
});
