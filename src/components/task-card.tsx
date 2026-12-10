import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Card, Chip } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Task, TaskStatus } from '@/types';
import { triggerLightHaptic } from '@/utils/haptics';
import {
  getTodayISO,
  getTomorrowISO,
  isTaskOverdue,
} from '@/utils/task-rules';

type TaskCardProps = {
  task: Task;
  index?: number;
  mode?: 'today' | 'pending';
  onStatusChange: (id: string, status: TaskStatus) => void;
  onPress: (task: Task) => void;
  onExtendPress?: (task: Task) => void;
  onDelete?: (task: Task) => void;
};

const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
  dropped: 'Dropped',
};

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  todo: 'in_progress',
  in_progress: 'done',
  done: 'done',
  dropped: 'todo',
};

function formatDeadline(dateISO: string, time24: string): string {
  const today = getTodayISO();
  const tomorrow = getTomorrowISO();

  let dayLabel = dateISO;
  if (dateISO === today) dayLabel = 'Today';
  else if (dateISO === tomorrow) dayLabel = 'Tomorrow';
  else {
    const [y, m, d] = dateISO.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    dayLabel = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  const [hhStr, mmStr] = time24.split(':');
  const hh = Number(hhStr ?? 9);
  const mm = mmStr ?? '00';
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;

  return `${dayLabel} • ${hour12}:${mm} ${suffix}`;
}

export function TaskCard({
  task,
  index = 0,
  mode = 'today',
  onStatusChange,
  onPress,
  onExtendPress,
  onDelete,
}: TaskCardProps) {
  const theme = useTheme();
  const isDone = task.status === 'done';
  const isDropped = task.status === 'dropped';
  const overdue = isTaskOverdue(task);
  const priorityStyle = theme.priority[task.priority];
  const priorityLabel =
    task.priority === 'high'
      ? 'Critical'
      : task.priority.charAt(0).toUpperCase() + task.priority.slice(1);

  const getStatusColors = () => {
    switch (task.status) {
      case 'done':
        return { color: theme.success, bg: theme.successSoft };
      case 'in_progress':
        return { color: theme.primary, bg: theme.primarySoft };
      case 'dropped':
        return { color: theme.textMuted, bg: theme.surfaceSecondary };
      case 'todo':
      default:
        return { color: theme.textSecondary, bg: theme.surfaceSecondary };
    }
  };

  const statusColors = getStatusColors();

  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 6) * 50)
        .duration(320)
        .springify()
        .damping(17)}>
      <Card
        onPress={isDone ? undefined : () => onPress(task)}
        accessibilityLabel={`Task: ${task.title}, ${priorityLabel} priority, ${STATUS_LABEL[task.status]}`}
        style={[
          (isDone || isDropped) && styles.mutedCard,
          overdue && { borderColor: theme.error, borderWidth: 1.5 },
        ]}>
        <View style={styles.row}>
          {/* One-tap Done checkbox (locked once Done) */}
          <Pressable
            disabled={isDone}
            onPress={() => {
              if (isDone) return;
              void triggerLightHaptic();
              onStatusChange(task.id, 'done');
            }}
            hitSlop={10}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isDone, disabled: isDone }}
            accessibilityLabel={
              isDone
                ? `${task.title} is completed`
                : `Mark ${task.title} as Done`
            }
            style={[
              styles.checkbox,
              {
                borderColor: isDone ? theme.success : priorityStyle.color,
                backgroundColor: isDone ? theme.success : 'transparent',
              },
            ]}>
            {isDone && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
          </Pressable>

          <View style={styles.body}>
            <View style={styles.titleRow}>
              <Text
                numberOfLines={2}
                style={[
                  Typography.bodySemiBold,
                  styles.titleText,
                  { color: overdue ? theme.error : theme.text },
                  (isDone || isDropped) && styles.strikethrough,
                ]}>
                {task.title}
              </Text>

              {overdue && (
                <View style={[styles.overduePill, { backgroundColor: theme.errorSoft }]}>
                  <Text style={[Typography.micro, { color: theme.error }]}>OVERDUE</Text>
                </View>
              )}
            </View>

            {task.notes ? (
              <Text
                numberOfLines={1}
                style={[Typography.caption, { color: theme.textSecondary }]}>
                {task.notes}
              </Text>
            ) : null}

            <View style={styles.metaRow}>
              <Chip
                label={priorityLabel}
                color={priorityStyle.color}
                backgroundColor={priorityStyle.bg}
                borderColor={priorityStyle.border}
              />

              {/* One-tap status cycle chip (locked once Done) */}
              <Chip
                label={STATUS_LABEL[task.status]}
                color={statusColors.color}
                backgroundColor={statusColors.bg}
                onPress={
                  isDone
                    ? undefined
                    : () => onStatusChange(task.id, NEXT_STATUS[task.status])
                }
              />

              <View style={styles.deadlinePill}>
                <Ionicons
                  name="time-outline"
                  size={13}
                  color={overdue ? theme.error : theme.textSecondary}
                />
                <Text
                  style={[
                    Typography.caption,
                    { color: overdue ? theme.error : theme.textSecondary },
                  ]}>
                  {formatDeadline(task.due_date, task.deadline_time)}
                </Text>
              </View>

              {task.reminder_interval_minutes > 0 && (
                <View style={styles.reminderBadge}>
                  <Ionicons
                    name="notifications-outline"
                    size={12}
                    color={theme.primary}
                  />
                  <Text style={[Typography.micro, { color: theme.primary }]}>
                    {task.reminder_interval_minutes}m
                  </Text>
                </View>
              )}

              {task.extension_count > 0 && (
                <View style={[styles.extBadge, { backgroundColor: theme.warningSoft }]}>
                  <Text style={[Typography.micro, { color: theme.warning }]}>
                    Pushed ×{task.extension_count}
                  </Text>
                </View>
              )}

              {onDelete && (
                <Pressable
                  onPress={() => {
                    void triggerLightHaptic();
                    onDelete(task);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${task.title}`}
                  style={{ marginLeft: 'auto', padding: 4 }}>
                  <Ionicons name="trash-outline" size={16} color={theme.error} />
                </Pressable>
              )}
            </View>

            {/* Pending screen quick actions: Done | Extend | Drop */}
            {mode === 'pending' && (
              <View style={styles.pendingActions}>
                <Pressable
                  onPress={() => {
                    void triggerLightHaptic();
                    onStatusChange(task.id, 'done');
                  }}
                  style={[styles.actionBtn, { backgroundColor: theme.successSoft }]}>
                  <Ionicons name="checkmark-circle-outline" size={14} color={theme.success} />
                  <Text style={[Typography.caption, { color: theme.success, fontWeight: '700' }]}>
                    Done
                  </Text>
                </Pressable>

                {onExtendPress && (
                  <Pressable
                    onPress={() => {
                      void triggerLightHaptic();
                      onExtendPress(task);
                    }}
                    style={[styles.actionBtn, { backgroundColor: theme.primarySoft }]}>
                    <Ionicons name="calendar-outline" size={14} color={theme.primary} />
                    <Text style={[Typography.caption, { color: theme.primary, fontWeight: '700' }]}>
                      Extend
                    </Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={() => {
                    void triggerLightHaptic();
                    onStatusChange(task.id, 'dropped');
                  }}
                  style={[styles.actionBtn, { backgroundColor: theme.errorSoft }]}>
                  <Ionicons name="close-circle-outline" size={14} color={theme.error} />
                  <Text style={[Typography.caption, { color: theme.error, fontWeight: '700' }]}>
                    Drop
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mutedCard: {
    opacity: 0.68,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: Radius.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  body: {
    flex: 1,
    gap: Spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  titleText: {
    flex: 1,
  },
  strikethrough: {
    textDecorationLine: 'line-through',
  },
  overduePill: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 2,
  },
  deadlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reminderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  extBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  pendingActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
});
