import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, SlideInDown } from 'react-native-reanimated';

import { Button } from '@/components/ui';
import { Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Task } from '@/types';

type DeleteTaskModalProps = {
  task: Task | null;
  onConfirm: (id: string) => void;
  onCancel: () => void;
};

export function DeleteTaskModal({
  task,
  onConfirm,
  onCancel,
}: DeleteTaskModalProps) {
  const theme = useTheme();

  if (!task) return null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <Animated.View entering={FadeIn.duration(160)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        </Animated.View>

        <Animated.View
          entering={SlideInDown.duration(260).easing(Easing.out(Easing.cubic))}
          style={[
            styles.card,
            Shadows.lg,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <View style={[styles.iconCircle, { backgroundColor: theme.errorSoft }]}>
            <Ionicons name="trash-outline" size={26} color={theme.error} />
          </View>

          <Text style={[Typography.subtitle, styles.center, { color: theme.text }]}>
            Delete Task?
          </Text>
          <Text style={[Typography.body, styles.center, { color: theme.textSecondary }]}>
            “{task.title}” will be permanently removed and its reminders cancelled.
          </Text>

          <View style={styles.actions}>
            <Button
              title="Delete"
              variant="danger"
              onPress={() => onConfirm(task.id)}
              fullWidth
            />
            <Button
              title="Cancel"
              variant="ghost"
              onPress={onCancel}
              fullWidth
            />
          </View>
        </Animated.View>
      </View>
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
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
});
