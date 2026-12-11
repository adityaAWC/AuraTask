import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, SlideInDown } from 'react-native-reanimated';

import { Button, Chip, Input } from '@/components/ui';
import { Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Priority, Task, UpdateTaskInput } from '@/types';
import { getTodayISO, getTomorrowISO } from '@/utils/task-rules';

type EditTaskModalProps = {
  task: Task | null;
  onSave: (id: string, updates: UpdateTaskInput) => void;
  onClose: () => void;
};

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'high', label: 'Critical' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const REMINDER_OPTIONS = [
  { value: 0, label: 'No reminder' },
  { value: 5, label: '5m before' },
  { value: 10, label: '10m before' },
  { value: 15, label: '15m before' },
  { value: 30, label: '30m before' },
];

export function EditTaskModal({ task, onSave, onClose }: EditTaskModalProps) {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [deadlineTime, setDeadlineTime] = useState('');
  const [reminderMinutes, setReminderMinutes] = useState(0);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!task) return;
    const timer = setTimeout(() => {
      setTitle(task.title);
      setPriority(task.priority);
      setDueDate(task.due_date);
      setDeadlineTime(task.deadline_time);
      setReminderMinutes(task.reminder_interval_minutes);
      setError(undefined);
    }, 0);
    return () => clearTimeout(timer);
  }, [task]);

  if (!task) return null;

  const handleSave = () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Task title cannot be empty.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate.trim())) {
      setError('Use YYYY-MM-DD format for date.');
      return;
    }
    if (dueDate.trim() < getTodayISO()) {
      setError('Due date cannot be in the past.');
      return;
    }
    if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(deadlineTime.trim())) {
      setError('Use HH:mm (24h) format for time, e.g. 18:30.');
      return;
    }

    onSave(task.id, {
      title: trimmedTitle,
      priority,
      due_date: dueDate.trim(),
      deadline_time: deadlineTime.trim(),
      reminder_interval_minutes: reminderMinutes,
    });
    onClose();
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View entering={FadeIn.duration(160)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View
          entering={SlideInDown.duration(260).easing(Easing.out(Easing.cubic))}
          style={[
            styles.card,
            Shadows.lg,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Ionicons name="create-outline" size={22} color={theme.primary} />
              <Text style={[Typography.subtitle, { color: theme.text }]}>
                Update Task
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Input
              label="Title"
              value={title}
              onChangeText={(t) => {
                setTitle(t);
                if (error) setError(undefined);
              }}
              placeholder="Task title"
            />

            <View style={styles.fieldGroup}>
              <Text style={[Typography.caption, { color: theme.textSecondary }]}>
                Priority
              </Text>
              <View style={styles.chipRow}>
                {PRIORITIES.map((p) => (
                  <Chip
                    key={p.value}
                    label={p.label}
                    selected={priority === p.value}
                    onPress={() => setPriority(p.value)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.dateHeader}>
                <Text style={[Typography.caption, { color: theme.textSecondary }]}>
                  Due Date (YYYY-MM-DD)
                </Text>
                <View style={styles.quickDates}>
                  <Chip
                    label="Today"
                    selected={dueDate === getTodayISO()}
                    onPress={() => setDueDate(getTodayISO())}
                  />
                  <Chip
                    label="Tomorrow"
                    selected={dueDate === getTomorrowISO()}
                    onPress={() => setDueDate(getTomorrowISO())}
                  />
                </View>
              </View>
              <Input
                value={dueDate}
                onChangeText={(t) => {
                  setDueDate(t);
                  if (error) setError(undefined);
                }}
                placeholder="YYYY-MM-DD"
              />
            </View>

            <Input
              label="Deadline Time (24h HH:mm)"
              value={deadlineTime}
              onChangeText={(t) => {
                setDeadlineTime(t);
                if (error) setError(undefined);
              }}
              placeholder="18:00"
            />

            <View style={styles.fieldGroup}>
              <Text style={[Typography.caption, { color: theme.textSecondary }]}>
                Reminder
              </Text>
              <View style={styles.chipRow}>
                {REMINDER_OPTIONS.map((opt) => (
                  <Chip
                    key={opt.value}
                    label={opt.label}
                    selected={reminderMinutes === opt.value}
                    onPress={() => setReminderMinutes(opt.value)}
                  />
                ))}
              </View>
            </View>

            {error ? (
              <Text style={[Typography.caption, { color: theme.error }]}>
                {error}
              </Text>
            ) : null}
          </ScrollView>

          <View style={styles.actions}>
            <Button title="Save Changes" onPress={handleSave} fullWidth />
            <Button title="Cancel" variant="ghost" onPress={onClose} fullWidth />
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
    padding: Spacing.lg,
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
    maxWidth: 420,
    maxHeight: '88%',
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  body: {
    flexGrow: 0,
  },
  bodyContent: {
    gap: Spacing.md,
  },
  fieldGroup: {
    gap: Spacing.xs,
  },
  dateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  quickDates: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  actions: {
    gap: Spacing.xs,
  },
});
