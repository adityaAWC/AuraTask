import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Button } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type NotificationPermissionModalProps = {
  visible: boolean;
  onAllow: () => void;
  onNotNow: () => void;
};

export function NotificationPermissionModal({
  visible,
  onAllow,
  onNotNow,
}: NotificationPermissionModalProps) {
  const theme = useTheme();

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onNotNow}>
      <View style={styles.overlay}>
        <Animated.View entering={FadeIn.duration(200)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onNotNow} />
        </Animated.View>

        <Animated.View
          entering={FadeInDown.duration(280).springify().damping(18)}
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <View style={[styles.iconCircle, { backgroundColor: theme.primarySoft }]}>
            <Ionicons name="notifications" size={32} color={theme.primary} />
          </View>
          <Text style={[Typography.subtitle, styles.center, { color: theme.text }]}>
            Stay on top of your deadlines
          </Text>
          <Text style={[Typography.body, styles.center, { color: theme.textSecondary }]}>
            Allow notifications so AuraTask can remind you before deadlines — with quick voice replies to mark tasks Done.
          </Text>
          <View style={styles.actions}>
            <Button title="Enable Reminders" onPress={onAllow} fullWidth />
            <Button
              title="Not Now"
              variant="ghost"
              onPress={onNotNow}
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
    maxWidth: 400,
    borderRadius: Radius.xl,
    borderWidth: 1,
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
  center: {
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
});
