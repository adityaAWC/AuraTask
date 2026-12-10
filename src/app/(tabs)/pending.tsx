import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeleteTaskModal } from '@/components/delete-task-modal';
import { EditTaskModal } from '@/components/edit-task-modal';
import { ExtendTaskModal } from '@/components/extend-task-modal';
import { TaskCard } from '@/components/task-card';
import { Chip, EmptyState, TaskListSkeleton } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTasks } from '@/context/tasks-context';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';
import { Priority, TaskStatus } from '@/types';
import { getPendingOverdueTasks, getTodayISO } from '@/utils/task-rules';

type PriorityFilter = 'all' | Priority;

export default function PendingScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { contentMaxWidth, horizontalPadding, isTablet } = useResponsive();
  const {
    tasks,
    isLoading,
    setTaskStatus,
    extendTask,
    splitTaskIntoSubtasks,
    updateTask,
    deleteTask,
  } = useTasks();

  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [extendingTask, setExtendingTask] = useState<ReturnType<typeof getPendingOverdueTasks>[number] | null>(null);
  const [editingLocalTask, setEditingLocalTask] = useState<ReturnType<typeof getPendingOverdueTasks>[number] | null>(null);
  const [deletingTask, setDeletingTask] = useState<ReturnType<typeof getPendingOverdueTasks>[number] | null>(null);

  const overdueTasks = useMemo(() => {
    const base = getPendingOverdueTasks(tasks, getTodayISO());
    if (priorityFilter === 'all') return base;
    return base.filter((t) => t.priority === priorityFilter);
  }, [tasks, priorityFilter]);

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
        <View style={styles.headerRow}>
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
          <View style={styles.header}>
            <Text style={[Typography.title, { color: theme.text }]}>
              Pending & Overdue
            </Text>
            <Text style={[Typography.caption, { color: theme.textSecondary }]}>
              {overdueTasks.length} unfinished{' '}
              {overdueTasks.length === 1 ? 'task' : 'tasks'} from earlier days
            </Text>
          </View>
        </View>

        {/* Priority Filter Chips */}
        <View style={styles.filterRow}>
          <Chip
            label="All"
            selected={priorityFilter === 'all'}
            onPress={() => setPriorityFilter('all')}
          />
          <Chip
            label="Critical"
            selected={priorityFilter === 'high'}
            color={priorityFilter === 'high' ? theme.priority.high.color : undefined}
            backgroundColor={priorityFilter === 'high' ? theme.priority.high.bg : undefined}
            borderColor={priorityFilter === 'high' ? theme.priority.high.border : undefined}
            onPress={() => setPriorityFilter('high')}
          />
          <Chip
            label="Medium"
            selected={priorityFilter === 'medium'}
            color={priorityFilter === 'medium' ? theme.priority.medium.color : undefined}
            backgroundColor={priorityFilter === 'medium' ? theme.priority.medium.bg : undefined}
            borderColor={priorityFilter === 'medium' ? theme.priority.medium.border : undefined}
            onPress={() => setPriorityFilter('medium')}
          />
          <Chip
            label="Low"
            selected={priorityFilter === 'low'}
            color={priorityFilter === 'low' ? theme.priority.low.color : undefined}
            backgroundColor={priorityFilter === 'low' ? theme.priority.low.bg : undefined}
            borderColor={priorityFilter === 'low' ? theme.priority.low.border : undefined}
            onPress={() => setPriorityFilter('low')}
          />
        </View>

        {/* List */}
        {isLoading ? (
          <TaskListSkeleton count={4} />
        ) : overdueTasks.length === 0 ? (
          <EmptyState
            icon="checkmark-done-circle-outline"
            title="No overdue tasks"
            description={
              priorityFilter === 'all'
                ? 'You are all caught up on earlier deadlines!'
                : `No overdue tasks with ${priorityFilter} priority.`
            }
            actionLabel="View Today"
            onAction={() => router.push('/(tabs)/today')}
          />
        ) : (
          <View style={[styles.list, isTablet && styles.grid]}>
            {overdueTasks.map((task, idx) => (
              <View key={task.id} style={isTablet ? styles.gridItem : undefined}>
                <TaskCard
                  task={task}
                  index={idx}
                  mode="pending"
                  onStatusChange={handleStatusChange}
                  onPress={handleOpenTask}
                  onExtendPress={(t) => setExtendingTask(t)}
                  onDelete={setDeletingTask}
                />
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <ExtendTaskModal
        task={extendingTask}
        onClose={() => setExtendingTask(null)}
        onExtend={(id, nextDate, nextTime) => {
          void extendTask(id, nextDate, nextTime);
        }}
        onSplit={(id, parts, dueDate, deadlineTime) => {
          void splitTaskIntoSubtasks(id, parts, dueDate, deadlineTime);
        }}
        onDrop={(id) => {
          void setTaskStatus(id, 'dropped');
        }}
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
  headerRow: {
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
  header: {
    gap: 2,
    flex: 1,
    flexShrink: 1,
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
});
