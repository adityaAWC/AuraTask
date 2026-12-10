import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CalendarModal } from '@/components/calendar-modal';
import { DeleteTaskModal } from '@/components/delete-task-modal';
import { EditTaskModal } from '@/components/edit-task-modal';
import { TaskCard } from '@/components/task-card';
import { Avatar, Card, Chip, EmptyState, TaskListSkeleton } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTasks } from '@/context/tasks-context';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';
import { TaskStatus } from '@/types';
import { getTodayISO, getTodayTasks } from '@/utils/task-rules';

type FilterTab = 'all' | 'todo' | 'in_progress' | 'done';

export default function TodayScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { contentMaxWidth, horizontalPadding, isTablet } = useResponsive();
  const { user } = useAuth();
  const { tasks, isLoading, setTaskStatus, updateTask, deleteTask } = useTasks();
  const [filter, setFilter] = useState<FilterTab>('all');
  const todayISO = getTodayISO();
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [editingLocalTask, setEditingLocalTask] = useState<(typeof tasks)[number] | null>(null);
  const [deletingTask, setDeletingTask] = useState<(typeof tasks)[number] | null>(null);

  const isViewingToday = selectedDate === todayISO;

  const markedDates = useMemo(
    () => new Set(tasks.map((t) => t.due_date)),
    [tasks]
  );

  const dayTasks = useMemo(
    () => getTodayTasks(tasks, selectedDate),
    [tasks, selectedDate]
  );

  const filteredTasks = useMemo(() => {
    if (filter === 'all') return dayTasks;
    return dayTasks.filter((t) => t.status === filter);
  }, [dayTasks, filter]);

  const doneCount = dayTasks.filter((t) => t.status === 'done').length;
  const progress =
    dayTasks.length === 0
      ? 0
      : Math.round((doneCount / dayTasks.length) * 100);

  const formattedDate = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
  }, [selectedDate]);

  const handleOpenTask = (task: (typeof tasks)[number]) => {
    setEditingLocalTask(task);
  };

  const handleStatusChange = (id: string, status: TaskStatus) => {
    void setTaskStatus(id, status);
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
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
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
            <View style={styles.headerText}>
              <Text style={[Typography.caption, { color: theme.textSecondary }]}>
                {formattedDate}
              </Text>
              <Text style={[Typography.title, { color: theme.text }]}>
                {isViewingToday ? 'Today' : 'Scheduled'}
              </Text>
            </View>
          </View>

          <View style={styles.headerRight}>
            <Pressable
              onPress={() => setCalendarOpen(true)}
              style={[
                styles.calendarBtn,
                { backgroundColor: theme.primarySoft },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Open calendar to schedule or view another day">
              <Ionicons name="calendar-outline" size={20} color={theme.primary} />
            </Pressable>
            <Avatar name={user?.name ?? 'User'} uri={user?.avatarUrl} size={40} />
          </View>
        </View>

        {!isViewingToday && (
          <View style={styles.dateBanner}>
            <Chip
              label={`Showing ${selectedDate} • Back to Today`}
              selected
              icon={<Ionicons name="today-outline" size={14} color={theme.primary} />}
              onPress={() => setSelectedDate(todayISO)}
            />
          </View>
        )}

        {/* Daily Progress Summary Card */}
        <Card style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={[Typography.bodySemiBold, { color: theme.text }]}>
                Daily Progress
              </Text>
              <Text style={[Typography.caption, { color: theme.textSecondary }]}>
                {doneCount} of {dayTasks.length} done
              </Text>
            </View>
            <View style={[styles.pctBadge, { backgroundColor: theme.primarySoft }]}>
              <Text style={[Typography.bodySemiBold, { color: theme.primary }]}>
                {progress}%
              </Text>
            </View>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: theme.surfaceSecondary }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${progress}%`, backgroundColor: theme.primary },
              ]}
            />
          </View>
        </Card>

        {/* Filter Chips */}
        <View style={styles.filterRow}>
          <Chip
            label={`All (${dayTasks.length})`}
            selected={filter === 'all'}
            onPress={() => setFilter('all')}
          />
          <Chip
            label="To Do"
            selected={filter === 'todo'}
            onPress={() => setFilter('todo')}
          />
          <Chip
            label="In Progress"
            selected={filter === 'in_progress'}
            onPress={() => setFilter('in_progress')}
          />
          <Chip
            label="Done"
            selected={filter === 'done'}
            onPress={() => setFilter('done')}
          />
        </View>

        {/* Task List */}
        {isLoading ? (
          <TaskListSkeleton count={3} />
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            icon="mic-outline"
            title={isViewingToday ? 'Clear schedule for today' : `No tasks for ${selectedDate}`}
            description="Tap the microphone to schedule a task using your voice."
            actionLabel="Speak a Task"
            onAction={() => router.push('/(tabs)/add')}
          />
        ) : (
          <View style={[styles.list, isTablet && styles.grid]}>
            {filteredTasks.map((task, idx) => (
              <View key={task.id} style={isTablet ? styles.gridItem : undefined}>
                <TaskCard
                  task={task}
                  index={idx}
                  mode="today"
                  onStatusChange={handleStatusChange}
                  onPress={handleOpenTask}
                  onDelete={setDeletingTask}
                />
              </View>
            ))}
          </View>
        )}

        {/* Quick tip */}
        {!isLoading && filteredTasks.length > 0 && (
          <View style={styles.tipRow}>
            <Ionicons name="information-circle-outline" size={15} color={theme.textMuted} />
            <Text style={[Typography.caption, { color: theme.textMuted }]}>
              Tap the status pill to cycle To Do → In Progress → Done, or tap a card to edit.
            </Text>
          </View>
        )}
      </ScrollView>

      <CalendarModal
        visible={calendarOpen}
        selectedDate={selectedDate}
        markedDates={markedDates}
        onSelectDate={(dateISO) => setSelectedDate(dateISO)}
        onClose={() => setCalendarOpen(false)}
      />

      <EditTaskModal
        task={editingLocalTask}
        onSave={(id, updates) => {
          void updateTask(id, updates);
        }}
        onClose={() => setEditingLocalTask(null)}
      />

      <DeleteTaskModal
        task={deletingTask}
        onConfirm={(id) => {
          void deleteTask(id);
          setDeletingTask(null);
        }}
        onCancel={() => setDeletingTask(null)}
      />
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  headerLeft: {
    flex: 1,
    flexShrink: 1,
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
  headerText: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  calendarBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateBanner: {
    flexDirection: 'row',
  },
  summaryCard: {
    gap: Spacing.md,
  },
  summaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pctBadge: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  progressTrack: {
    height: 8,
    width: '100%',
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  list: {
    gap: Spacing.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  gridItem: {
    width: '48.8%',
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: Spacing.sm,
  },
});
