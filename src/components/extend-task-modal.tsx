import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Button, Card, Chip, Input } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Task } from '@/types';
import {
  getOffsetDateISO,
  getTomorrowISO,
  shouldTriggerExtensionWarning,
} from '@/utils/task-rules';

type ExtendTaskModalProps = {
  task: Task | null;
  onClose: () => void;
  onExtend: (taskId: string, nextDueDate: string, nextDeadlineTime: string) => void;
  onSplit: (
    taskId: string,
    subtaskTitles: string[],
    dueDate: string,
    deadlineTime: string
  ) => void;
  onDrop: (taskId: string) => void;
};

export function ExtendTaskModal({
  task,
  onClose,
  onExtend,
  onSplit,
  onDrop,
}: ExtendTaskModalProps) {
  if (!task) return null;

  return (
    <ExtendModalContent
      key={task.id}
      task={task}
      onClose={onClose}
      onExtend={onExtend}
      onSplit={onSplit}
      onDrop={onDrop}
    />
  );
}

function ExtendModalContent({
  task,
  onClose,
  onExtend,
  onSplit,
  onDrop,
}: {
  task: Task;
  onClose: () => void;
  onExtend: (taskId: string, nextDueDate: string, nextDeadlineTime: string) => void;
  onSplit: (
    taskId: string,
    subtaskTitles: string[],
    dueDate: string,
    deadlineTime: string
  ) => void;
  onDrop: (taskId: string) => void;
}) {
  const theme = useTheme();
  const [selectedDate, setSelectedDate] = useState(getTomorrowISO());
  const [customDate, setCustomDate] = useState(getTomorrowISO());
  const [customTime, setCustomTime] = useState(task.deadline_time || '15:00');
  const [splitMode, setSplitMode] = useState(false);
  const [subtask1, setSubtask1] = useState(`${task.title} — Part 1`);
  const [subtask2, setSubtask2] = useState(`${task.title} — Part 2`);

  const showWarning = shouldTriggerExtensionWarning(task.extension_count);

  const dateChoices = [
    { label: 'Tomorrow', value: getTomorrowISO() },
    { label: '+2 Days', value: getOffsetDateISO(2) },
    { label: 'Next Week', value: getOffsetDateISO(7) },
  ];

  const handleConfirmExtend = () => {
    const finalDate = /^\d{4}-\d{2}-\d{2}$/.test(customDate.trim())
      ? customDate.trim()
      : selectedDate;
    const finalTime = /^\d{2}:\d{2}$/.test(customTime.trim())
      ? customTime.trim()
      : task.deadline_time;
    onExtend(task.id, finalDate, finalTime);
    onClose();
  };

  const handleConfirmSplit = () => {
    const parts = [subtask1, subtask2].map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) return;
    onSplit(task.id, parts, selectedDate, customTime);
    onClose();
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View entering={FadeIn.duration(200)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View
          entering={FadeInDown.duration(280).springify().damping(18)}
          style={[
            styles.modalCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <View style={styles.header}>
            <Text style={[Typography.subtitle, { color: theme.text }]}>
              {splitMode ? 'Split Task' : 'Extend Task'}
            </Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close extend modal">
              <Ionicons name="close" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          <Text style={[Typography.bodySemiBold, { color: theme.text }]} numberOfLines={2}>
            {task.title}
          </Text>

          {/* Extension Rule Warning at extension_count >= 3 */}
          {showWarning && (
            <Card
              style={[
                styles.warningBox,
                { backgroundColor: theme.warningSoft, borderColor: theme.warning },
              ]}>
              <View style={styles.warningHeader}>
                <Ionicons name="warning" size={18} color={theme.warning} />
                <Text style={[Typography.bodySemiBold, { color: theme.warning }]}>
                  Pushed {task.extension_count} times
                </Text>
              </View>
              <Text style={[Typography.caption, { color: theme.text }]}>
                This task has been extended {task.extension_count} times (originally due{' '}
                {task.original_due_date}). Consider splitting it into smaller steps or dropping it.
              </Text>
              <View style={styles.warningActions}>
                <Button
                  title={splitMode ? 'Back to Extend' : 'Split Task'}
                  variant="secondary"
                  onPress={() => setSplitMode((prev) => !prev)}
                  style={styles.halfBtn}
                />
                <Button
                  title="Drop Task"
                  variant="danger"
                  onPress={() => {
                    onDrop(task.id);
                    onClose();
                  }}
                  style={styles.halfBtn}
                />
              </View>
            </Card>
          )}

          {splitMode ? (
            <View style={styles.form}>
              <Input
                label="Smaller Task 1"
                value={subtask1}
                onChangeText={setSubtask1}
              />
              <Input
                label="Smaller Task 2"
                value={subtask2}
                onChangeText={setSubtask2}
              />
              <Button
                title="Create Smaller Tasks"
                onPress={handleConfirmSplit}
                fullWidth
              />
            </View>
          ) : (
            <View style={styles.form}>
              <View style={styles.chipRow}>
                {dateChoices.map((opt) => (
                  <Chip
                    key={opt.value}
                    label={opt.label}
                    selected={selectedDate === opt.value}
                    onPress={() => {
                      setSelectedDate(opt.value);
                      setCustomDate(opt.value);
                    }}
                  />
                ))}
              </View>

              <View style={styles.inputRow}>
                <Input
                  label="Date (YYYY-MM-DD)"
                  value={customDate}
                  onChangeText={setCustomDate}
                  containerStyle={styles.halfBtn}
                />
                <Input
                  label="Time (HH:mm)"
                  value={customTime}
                  onChangeText={setCustomTime}
                  containerStyle={styles.halfBtn}
                />
              </View>

              <Button
                title="Extend Deadline"
                onPress={handleConfirmExtend}
                fullWidth
                icon={<Ionicons name="calendar" size={18} color="#FFFFFF" />}
              />
            </View>
          )}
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
  modalCard: {
    width: '100%',
    maxWidth: 440,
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
  warningBox: {
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  warningHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  warningActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  halfBtn: {
    flex: 1,
  },
  form: {
    gap: Spacing.md,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  inputRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
});
