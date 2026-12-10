import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn } from 'react-native-reanimated';

import { Button } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { triggerLightHaptic } from '@/utils/haptics';
import { formatDateISO, getTodayISO } from '@/utils/task-rules';

type CalendarModalProps = {
  visible: boolean;
  selectedDate: string; // YYYY-MM-DD
  markedDates?: Set<string>;
  onSelectDate: (dateISO: string) => void;
  onScheduleForDate?: (dateISO: string) => void;
  onClose: () => void;
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseMonthStart(dateISO: string): Date {
  const [y, m] = dateISO.split('-').map(Number);
  return new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
}

export function CalendarModal({
  visible,
  selectedDate,
  markedDates,
  onSelectDate,
  onScheduleForDate,
  onClose,
}: CalendarModalProps) {
  const theme = useTheme();
  const [viewMonth, setViewMonth] = useState<Date>(() =>
    parseMonthStart(selectedDate || getTodayISO())
  );
  const [draftDate, setDraftDate] = useState<string>(selectedDate || getTodayISO());

  const todayISO = getTodayISO();

  const daysGrid = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: (string | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(formatDateISO(new Date(year, month, day)));
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewMonth]);

  const monthLabel = viewMonth.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const shiftMonth = (delta: number) => {
    void triggerLightHaptic();
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const handleDayPress = (dateISO: string) => {
    void triggerLightHaptic();
    setDraftDate(dateISO);
    onSelectDate(dateISO);
    if (!onScheduleForDate) {
      onClose();
    }
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View entering={FadeIn.duration(180)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View
          entering={FadeIn.duration(200).easing(Easing.out(Easing.cubic))}
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          {/* Header */}
          <View style={styles.header}>
            <Pressable
              onPress={() => shiftMonth(-1)}
              style={[styles.navBtn, { backgroundColor: theme.surfaceSecondary }]}
              accessibilityLabel="Previous month">
              <Ionicons name="chevron-back" size={18} color={theme.text} />
            </Pressable>

            <Text style={[Typography.subtitle, { color: theme.text }]}>
              {monthLabel}
            </Text>

            <Pressable
              onPress={() => shiftMonth(1)}
              style={[styles.navBtn, { backgroundColor: theme.surfaceSecondary }]}
              accessibilityLabel="Next month">
              <Ionicons name="chevron-forward" size={18} color={theme.text} />
            </Pressable>
          </View>

          {/* Weekday Labels */}
          <View style={styles.weekRow}>
            {WEEKDAYS.map((day) => (
              <Text
                key={day}
                style={[
                  Typography.micro,
                  styles.weekLabel,
                  { color: theme.textMuted },
                ]}>
                {day}
              </Text>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.grid}>
            {daysGrid.map((dateISO, idx) => {
              if (!dateISO) {
                return <View key={`empty-${idx}`} style={styles.dayCell} />;
              }

              const dayNum = Number(dateISO.split('-')[2]);
              const isSelected = dateISO === draftDate;
              const isToday = dateISO === todayISO;
              const hasTasks = markedDates?.has(dateISO) ?? false;

              return (
                <Pressable
                  key={dateISO}
                  onPress={() => handleDayPress(dateISO)}
                  style={[
                    styles.dayCell,
                    isSelected && { backgroundColor: theme.primary },
                    !isSelected &&
                      isToday && {
                        borderWidth: 1.5,
                        borderColor: theme.primary,
                      },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${dateISO}`}>
                  <Text
                    style={[
                      Typography.bodyMedium,
                      {
                        color: isSelected
                          ? '#FFFFFF'
                          : isToday
                            ? theme.primary
                            : theme.text,
                      },
                    ]}>
                    {dayNum}
                  </Text>
                  {hasTasks && (
                    <View
                      style={[
                        styles.dot,
                        {
                          backgroundColor: isSelected ? '#FFFFFF' : theme.primary,
                        },
                      ]}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Footer Actions */}
          <View style={styles.footer}>
            {onScheduleForDate ? (
              <>
                <Button
                  title={`Schedule Task (${draftDate === todayISO ? 'Today' : draftDate})`}
                  onPress={() => {
                    onScheduleForDate(draftDate);
                    onClose();
                  }}
                  fullWidth
                  icon={<Ionicons name="add-circle" size={18} color="#FFFFFF" />}
                />
                <Button
                  title="View Selected Day"
                  variant="secondary"
                  onPress={() => {
                    onSelectDate(draftDate);
                    onClose();
                  }}
                  fullWidth
                />
              </>
            ) : (
              <Button title="Close" variant="ghost" onPress={onClose} fullWidth />
            )}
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
    maxWidth: 400,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekLabel: {
    flex: 1,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: Radius.full,
    position: 'absolute',
    bottom: 5,
  },
  footer: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
});
