import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationPermissionModal } from '@/components/notification-permission-modal';
import { Card, Chip } from '@/components/ui';
import { Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTasks } from '@/context/tasks-context';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';
import { useVoiceInput } from '@/hooks/use-voice-input';
import { aiService } from '@/services/aiService';
import { notificationService } from '@/services/notificationService';
import {
  parseDateAnswer,
  parseIntervalAnswer,
  parsePriorityAnswer,
  parseTimeAnswer,
} from '@/services/voiceCommandParser';
import { voiceService } from '@/services/voiceService';
import { Priority, Task } from '@/types';
import { triggerLightHaptic, triggerMediumHaptic } from '@/utils/haptics';
import {
  getPendingOverdueTasks,
  getTodayISO,
  getTodayTasks,
  isUnfinishedStatus,
} from '@/utils/task-rules';

type ChatMessage = {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  task?: Task;
};

type DraftStep = 'due_date' | 'deadline_time' | 'priority' | 'reminder';

type TaskDraft = {
  title: string;
  due_date?: string;
  deadline_time?: string;
  priority?: Priority;
  reminder_interval_minutes?: number;
  step: DraftStep;
};

const SAMPLE_VOICE_COMMANDS = ['What are my tasks today?'];

const STEP_LABELS: Record<DraftStep, string> = {
  due_date: 'Step 1/4 • Due Date',
  deadline_time: 'Step 2/4 • Deadline Time',
  priority: 'Step 3/4 • Priority',
  reminder: 'Step 4/4 • Reminder',
};

function getNextMissingStep(draft: Omit<TaskDraft, 'step'>): DraftStep | null {
  if (!draft.due_date) return 'due_date';
  if (!draft.deadline_time) return 'deadline_time';
  if (!draft.priority) return 'priority';
  if (draft.reminder_interval_minutes === undefined) return 'reminder';
  return null;
}

function getPromptForStep(title: string, step: DraftStep): string {
  switch (step) {
    case 'due_date':
      return `Got it: "${title}". Which day should I schedule it for? (Today, Tomorrow, or say a date)`;
    case 'deadline_time':
      return 'What time is the deadline? (e.g. 5 PM, 18:30, or in 5 minutes)';
    case 'priority':
      return 'What priority should I set? High, Medium, or Low?';
    case 'reminder':
      return 'How often should I remind you? (Every 1 min, 5 min, 15 min, 30 min, or No reminder)';
  }
}

function EqualizerBars({ isListening }: { isListening: boolean }) {
  const theme = useTheme();
  const bars = [0, 1, 2, 3, 4];

  return (
    <View style={styles.eqRow}>
      {bars.map((i) => (
        <EqualizerBar key={i} index={i} isListening={isListening} color={isListening ? theme.error : theme.primary} />
      ))}
    </View>
  );
}

function EqualizerBar({
  index,
  isListening,
  color,
}: {
  index: number;
  isListening: boolean;
  color: string;
}) {
  const barHeight = useSharedValue(6);

  useEffect(() => {
    if (isListening) {
      barHeight.value = withRepeat(
        withSequence(
          withTiming(10 + ((index * 7) % 18), {
            duration: 240 + index * 55,
            easing: Easing.inOut(Easing.quad),
          }),
          withTiming(6, {
            duration: 240 + index * 55,
            easing: Easing.inOut(Easing.quad),
          })
        ),
        -1,
        true
      );
    } else {
      barHeight.value = withRepeat(
        withSequence(
          withTiming(8 + (index % 3) * 3, {
            duration: 900 + index * 150,
            easing: Easing.inOut(Easing.sin),
          }),
          withTiming(5, {
            duration: 900 + index * 150,
            easing: Easing.inOut(Easing.sin),
          })
        ),
        -1,
        true
      );
    }
  }, [barHeight, index, isListening]);

  const barStyle = useAnimatedStyle(() => ({
    height: barHeight.value,
  }));

  return (
    <Animated.View
      style={[
        styles.eqBar,
        { backgroundColor: color },
        barStyle,
      ]}
    />
  );
}

function AnimatedVoiceOrb({
  isListening,
  onPress,
  compact = false,
}: {
  isListening: boolean;
  onPress: () => void;
  compact?: boolean;
}) {
  const theme = useTheme();
  const touchSize = compact ? 124 : 176;
  const haloSize = compact ? 98 : 138;
  const orbitSize = compact ? 112 : 158;
  const coreSize = compact ? 80 : 112;
  const iconSize = compact ? 30 : 40;
  const coreScale = useSharedValue(1);
  const floatY = useSharedValue(0);
  const haloScale = useSharedValue(1);
  const haloOpacity = useSharedValue(0.35);
  const orbitDeg = useSharedValue(0);

  useEffect(() => {
    orbitDeg.value = withRepeat(
      withTiming(360, { duration: isListening ? 2400 : 7500, easing: Easing.linear }),
      -1,
      false
    );

    floatY.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
        withTiming(5, { duration: 1800, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );

    if (isListening) {
      coreScale.value = withRepeat(
        withSequence(
          withTiming(1.14, { duration: 420, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.96, { duration: 420, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        true
      );
      haloScale.value = withRepeat(
        withSequence(
          withTiming(1.55, { duration: 850, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 0 })
        ),
        -1,
        false
      );
      haloOpacity.value = withRepeat(
        withSequence(
          withTiming(0.5, { duration: 0 }),
          withTiming(0, { duration: 850, easing: Easing.out(Easing.quad) })
        ),
        -1,
        false
      );
    } else {
      coreScale.value = withRepeat(
        withSequence(
          withTiming(1.06, { duration: 2000, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.98, { duration: 2000, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      );
      haloScale.value = withRepeat(
        withSequence(
          withTiming(1.28, { duration: 2200, easing: Easing.out(Easing.sin) }),
          withTiming(1, { duration: 2200, easing: Easing.in(Easing.sin) })
        ),
        -1,
        true
      );
      haloOpacity.value = withTiming(0.28, { duration: 400 });
    }
  }, [coreScale, floatY, haloOpacity, haloScale, isListening, orbitDeg]);

  const orbStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }, { scale: coreScale.value }],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }, { scale: haloScale.value }],
    opacity: haloOpacity.value,
  }));

  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }, { rotate: `${orbitDeg.value}deg` }],
  }));

  const coreColor = isListening ? theme.error : theme.primary;

  return (
    <Pressable
      onPress={onPress}
      style={[styles.orbTouch, { width: touchSize, height: touchSize }]}
      accessibilityRole="button"
      accessibilityLabel={isListening ? 'Stop voice assistant' : 'Activate voice assistant'}>
      <Animated.View
        style={[
          styles.orbHalo,
          { width: haloSize, height: haloSize, backgroundColor: coreColor },
          haloStyle,
        ]}
      />
      <Animated.View
        style={[
          styles.orbitRing,
          { width: orbitSize, height: orbitSize, borderColor: `${coreColor}66` },
          orbitStyle,
        ]}>
        <View style={[styles.orbitNode, { backgroundColor: coreColor }]} />
      </Animated.View>
      <Animated.View
        style={[
          styles.orbCore,
          Shadows.lg,
          { width: coreSize, height: coreSize, backgroundColor: coreColor },
          orbStyle,
        ]}>
        <View style={styles.orbHighlight} />
        <View style={styles.orbInnerGlow} />
        <Ionicons
          name={isListening ? 'radio' : 'mic'}
          size={iconSize}
          color="#FFFFFF"
        />
      </Animated.View>
    </Pressable>
  );
}

type FallingBallSpec = {
  id: string;
  size: number;
  leftPct: `${number}%`;
  color: string;
  duration: number;
  delay: number;
};

const FALLING_BALLS: FallingBallSpec[] = [
  { id: 'b1', size: 14, leftPct: '12%', color: 'rgba(79, 70, 229, 0.10)', duration: 4800, delay: 0 },
  { id: 'b2', size: 36, leftPct: '30%', color: 'rgba(99, 102, 241, 0.08)', duration: 6400, delay: 700 },
  { id: 'b3', size: 20, leftPct: '55%', color: 'rgba(16, 185, 129, 0.09)', duration: 5200, delay: 1300 },
  { id: 'b4', size: 46, leftPct: '78%', color: 'rgba(79, 70, 229, 0.07)', duration: 7000, delay: 400 },
  { id: 'b5', size: 16, leftPct: '88%', color: 'rgba(245, 158, 11, 0.09)', duration: 4600, delay: 1800 },
];

function FallingBall({
  spec,
  isListening,
  screenHeight,
}: {
  spec: FallingBallSpec;
  isListening: boolean;
  screenHeight: number;
}) {
  const translateY = useSharedValue(-80);
  const scale = useSharedValue(0.8);

  useEffect(() => {
    const speedFactor = isListening ? 0.65 : 1;
    translateY.value = -80;
    translateY.value = withRepeat(
      withSequence(
        withTiming(-80, { duration: spec.delay }),
        withTiming(screenHeight + 80, {
          duration: Math.round(spec.duration * speedFactor),
          easing: Easing.linear,
        })
      ),
      -1,
      false
    );

    scale.value = withRepeat(
      withSequence(
        withTiming(1.18, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.78, { duration: 1400, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
  }, [isListening, scale, screenHeight, spec.delay, spec.duration, translateY]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: 0,
          left: spec.leftPct,
          width: spec.size,
          height: spec.size,
          borderRadius: spec.size / 2,
          backgroundColor: spec.color,
        },
        style,
      ]}
    />
  );
}

function FallingBallsBackground({
  isListening,
  screenHeight,
}: {
  isListening: boolean;
  screenHeight: number;
}) {
  return (
    <View style={styles.ballsLayer} pointerEvents="none">
      {FALLING_BALLS.map((spec) => (
        <FallingBall
          key={spec.id}
          spec={spec}
          isListening={isListening}
          screenHeight={screenHeight}
        />
      ))}
    </View>
  );
}

export default function VoiceAssistantScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [slideKey, setSlideKey] = useState(0);
  const {
    contentMaxWidth,
    horizontalPadding,
    height,
    isCompact,
    isShortScreen,
    isTablet,
  } = useResponsive();
  const { user, voiceRemindersEnabled } = useAuth();
  const {
    tasks,
    pendingWakeCommand,
    setPendingWakeCommand,
    editingTask,
    setEditingTask,
    createTask,
    updateTask,
    setTaskStatus,
    extendTask,
    deleteTask,
  } = useTasks();

  const firstName = user?.name?.trim().split(' ')[0] || 'there';

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const autoListenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoListenRef = useRef<() => void>(() => {});
  const lastReferencedTaskIdRef = useRef<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const [activeEditTask, setActiveEditTask] = useState<Task | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const geminiEnabled = aiService.isGeminiConfigured();
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  useFocusEffect(
    useCallback(() => {
      setSlideKey((prev) => prev + 1);
      return () => {
        setMessages([]);
        setDraft(null);
        setActiveEditTask(null);
        setChatInput('');
      };
    }, [])
  );

  const appendMessage = useCallback(
    (
      msg: Omit<ChatMessage, 'id'>,
      speak = false,
      onSpeechDone?: () => void
    ) => {
      const entry: ChatMessage = {
        ...msg,
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setMessages((prev) => [...prev, entry]);
      if (speak && voiceRemindersEnabled) {
        voiceService.speakText(msg.text, undefined, onSpeechDone);
      } else if (onSpeechDone) {
        onSpeechDone();
      }
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 80);
    },
    [voiceRemindersEnabled]
  );

  const finalizeTaskCreation = useCallback(
    async (data: {
      title: string;
      due_date: string;
      deadline_time: string;
      priority: Priority;
      reminder_interval_minutes: number;
    }) => {
      const created = await createTask(data);
      lastReferencedTaskIdRef.current = created.id;
      const reminderText =
        created.reminder_interval_minutes > 0
          ? `reminder every ${created.reminder_interval_minutes} min`
          : 'no reminder';
      appendMessage(
        {
          sender: 'assistant',
          text: `All set, ${firstName}! Scheduled "${created.title}" for ${created.due_date} at ${created.deadline_time} (${created.priority} priority, ${reminderText}).`,
          task: created,
        },
        true
      );
      if (created.reminder_interval_minutes > 0) {
        const granted = await notificationService.hasPermission();
        if (!granted) setShowPermissionModal(true);
      }
    },
    [appendMessage, createTask, firstName]
  );

  const findMatchingTask = useCallback(
    (query: string, useLastTask?: boolean): Task | undefined => {
      if (useLastTask && lastReferencedTaskIdRef.current) {
        const remembered = tasks.find((t) => t.id === lastReferencedTaskIdRef.current);
        if (remembered) return remembered;
      }
      const q = query.toLowerCase().trim();
      const unfinished = tasks.filter((t) => isUnfinishedStatus(t.status));
      if (!q) return unfinished[0];
      return (
        unfinished.find((t) => t.title.toLowerCase().includes(q)) ??
        tasks.find((t) => t.title.toLowerCase().includes(q))
      );
    },
    [tasks]
  );

  const handleVoiceTranscript = useCallback(
    async (transcript: string) => {
      appendMessage({ sender: 'user', text: transcript });
      const lower = transcript.trim().toLowerCase();

      if (activeEditTask) {
        if (/\b(cancel|stop|nevermind|never mind|abort)\b/.test(lower)) {
          setActiveEditTask(null);
          appendMessage(
            { sender: 'assistant', text: 'Cancelled editing. What would you like to do next?' },
            true
          );
          return;
        }

        if (/\b(delete|remove|drop)\b/.test(lower)) {
          const deletedTitle = activeEditTask.title;
          await deleteTask(activeEditTask.id);
          setActiveEditTask(null);
          appendMessage(
            { sender: 'assistant', text: `Deleted "${deletedTitle}" and cancelled its reminders.` },
            true
          );
          return;
        }

        setIsThinking(true);
        const { command: editCmd } = await aiService.interpretVoiceCommand(
          `update ${activeEditTask.title} ${transcript}`,
          tasks
        );
        setIsThinking(false);

        if (editCmd.type === 'update') {
          const updates: {
            title?: string;
            priority?: Priority;
            due_date?: string;
            deadline_time?: string;
            reminder_interval_minutes?: number;
          } = {};
          if (editCmd.newTitle) updates.title = editCmd.newTitle;
          if (editCmd.priority) updates.priority = editCmd.priority;
          if (editCmd.due_date) updates.due_date = editCmd.due_date;
          if (editCmd.deadline_time) updates.deadline_time = editCmd.deadline_time;
          if (editCmd.reminder_interval_minutes !== undefined) {
            updates.reminder_interval_minutes = editCmd.reminder_interval_minutes;
          }

          if (Object.keys(updates).length > 0) {
            await updateTask(activeEditTask.id, updates);
            const changedSummary = [
              updates.title ? `title to "${updates.title}"` : null,
              updates.priority ? `${updates.priority} priority` : null,
              updates.due_date ? `date ${updates.due_date}` : null,
              updates.deadline_time ? `time ${updates.deadline_time}` : null,
              updates.reminder_interval_minutes !== undefined
                ? updates.reminder_interval_minutes === 0
                  ? 'no reminder'
                  : `reminder every ${updates.reminder_interval_minutes} min`
                : null,
            ]
              .filter(Boolean)
              .join(', ');

            const editedTitle = activeEditTask.title;
            setActiveEditTask(null);
            appendMessage(
              {
                sender: 'assistant',
                text: `Updated "${editedTitle}": ${changedSummary}.`,
              },
              true
            );
            return;
          }
        }

        appendMessage(
          {
            sender: 'assistant',
            text: 'Tell me what to change — for example: "reminder every 5 minutes", "high priority", "tomorrow at 6 pm", or "rename to ...".',
          },
          true,
          () => autoListenRef.current()
        );
        return;
      }

      if (draft) {
        if (/\b(cancel|stop|nevermind|never mind|abort)\b/.test(lower)) {
          setDraft(null);
          appendMessage(
            { sender: 'assistant', text: 'Cancelled. What would you like to do next?' },
            true
          );
          return;
        }

        const updated: Omit<TaskDraft, 'step'> = {
          title: draft.title,
          due_date: draft.due_date,
          deadline_time: draft.deadline_time,
          priority: draft.priority,
          reminder_interval_minutes: draft.reminder_interval_minutes,
        };

        if (draft.step === 'due_date') {
          updated.due_date = parseDateAnswer(transcript);
        } else if (draft.step === 'deadline_time') {
          updated.deadline_time = parseTimeAnswer(transcript);
        } else if (draft.step === 'priority') {
          updated.priority = parsePriorityAnswer(transcript);
        } else if (draft.step === 'reminder') {
          updated.reminder_interval_minutes = parseIntervalAnswer(transcript);
        }

        const nextStep = getNextMissingStep(updated);
        if (nextStep) {
          setDraft({ ...updated, step: nextStep });
          appendMessage(
            { sender: 'assistant', text: getPromptForStep(updated.title, nextStep) },
            true,
            () => autoListenRef.current()
          );
        } else {
          setDraft(null);
          await finalizeTaskCreation({
            title: updated.title,
            due_date: updated.due_date ?? getTodayISO(),
            deadline_time: updated.deadline_time ?? '15:00',
            priority: updated.priority ?? 'medium',
            reminder_interval_minutes: updated.reminder_interval_minutes ?? 0,
          });
        }
        return;
      }

      setIsThinking(true);
      const { command: cmd, aiReply } = await aiService.interpretVoiceCommand(
        transcript,
        tasks,
        new Date(),
        messages.slice(-6).map((m) => ({ sender: m.sender, text: m.text }))
      );
      setIsThinking(false);

      switch (cmd.type) {
        case 'greeting': {
          const todayList = getTodayTasks(tasks, getTodayISO());
          const remaining = todayList.filter((t) => isUnfinishedStatus(t.status)).length;
          const overdue = getPendingOverdueTasks(tasks, getTodayISO()).length;
          const summary =
            remaining === 0 && overdue === 0
              ? `Hey ${firstName}! Your schedule is clear right now. What would you like to plan?`
              : `Hey ${firstName}! You have ${remaining} task${remaining === 1 ? '' : 's'} left today${
                  overdue > 0 ? ` and ${overdue} overdue` : ''
                }. What's on your mind?`;
          appendMessage(
            { sender: 'assistant', text: summary },
            true,
            () => autoListenRef.current()
          );
          break;
        }

        case 'create': {
          const allScheduleGiven =
            cmd.hasExplicitDate && cmd.hasExplicitTime && cmd.hasExplicitInterval;
          const initialDraft: Omit<TaskDraft, 'step'> = {
            title: cmd.title,
            due_date: cmd.hasExplicitDate ? cmd.due_date : undefined,
            deadline_time: cmd.hasExplicitTime ? cmd.deadline_time : undefined,
            priority:
              cmd.hasExplicitPriority || allScheduleGiven
                ? cmd.priority
                : undefined,
            reminder_interval_minutes: cmd.hasExplicitInterval
              ? cmd.reminder_interval_minutes
              : undefined,
          };

          const missingStep = getNextMissingStep(initialDraft);
          if (!missingStep) {
            await finalizeTaskCreation({
              title: cmd.title,
              due_date: cmd.due_date,
              deadline_time: cmd.deadline_time,
              priority: cmd.priority,
              reminder_interval_minutes: cmd.reminder_interval_minutes,
            });
          } else {
            setDraft({ ...initialDraft, step: missingStep });
            appendMessage(
              {
                sender: 'assistant',
                text: getPromptForStep(cmd.title, missingStep),
              },
              true,
              () => autoListenRef.current()
            );
          }
          break;
        }

        case 'update': {
          const match = findMatchingTask(cmd.query, cmd.useLastTask);
          if (!match) {
            appendMessage(
              {
                sender: 'assistant',
                text: `I couldn't find a task matching "${cmd.query}" to update.`,
              },
              true
            );
            return;
          }
          if (match.status === 'done') {
            appendMessage(
              {
                sender: 'assistant',
                text: `"${match.title}" is already Done and cannot be modified.`,
              },
              true
            );
            return;
          }

          const updates: {
            title?: string;
            priority?: Priority;
            due_date?: string;
            deadline_time?: string;
            reminder_interval_minutes?: number;
          } = {};
          if (cmd.newTitle) updates.title = cmd.newTitle;
          if (cmd.priority) updates.priority = cmd.priority;
          if (cmd.due_date) updates.due_date = cmd.due_date;
          if (cmd.deadline_time) updates.deadline_time = cmd.deadline_time;
          if (cmd.reminder_interval_minutes !== undefined) {
            updates.reminder_interval_minutes = cmd.reminder_interval_minutes;
          }

          if (Object.keys(updates).length === 0) {
            appendMessage(
              {
                sender: 'assistant',
                text: `Tell me what to update on "${match.title}" — e.g., priority, time, date, or new name.`,
              },
              true
            );
            return;
          }

          await updateTask(match.id, updates);
          appendMessage(
            {
              sender: 'assistant',
              text: `Updated "${updates.title ?? match.title}" (${[
                updates.priority ? `${updates.priority} priority` : null,
                updates.due_date ?? null,
                updates.deadline_time ?? null,
                updates.reminder_interval_minutes !== undefined
                  ? `reminder every ${updates.reminder_interval_minutes}m`
                  : null,
              ]
                .filter(Boolean)
                .join(', ')}).`,
            },
            true
          );
          break;
        }

        case 'done': {
          const match = findMatchingTask(cmd.query, cmd.useLastTask);
          if (!match) {
            appendMessage(
              {
                sender: 'assistant',
                text: `I couldn't find an active task matching "${cmd.query}".`,
              },
              true
            );
            return;
          }
          await setTaskStatus(match.id, 'done');
          appendMessage(
            {
              sender: 'assistant',
              text: `Nice work, ${firstName}! Marked "${match.title}" as Done and cancelled its reminders.`,
            },
            true
          );
          break;
        }

        case 'extend': {
          const match = findMatchingTask(cmd.query, cmd.useLastTask);
          if (!match) {
            appendMessage(
              {
                sender: 'assistant',
                text: `I couldn't find a task matching "${cmd.query}" to extend.`,
              },
              true
            );
            return;
          }
          await extendTask(match.id, cmd.due_date, cmd.deadline_time);
          appendMessage(
            {
              sender: 'assistant',
              text: `Extended "${match.title}" to ${cmd.due_date}${
                cmd.deadline_time ? ` at ${cmd.deadline_time}` : ''
              }.`,
            },
            true
          );
          break;
        }

        case 'drop': {
          const match = findMatchingTask(cmd.query, cmd.useLastTask);
          if (!match) {
            appendMessage(
              {
                sender: 'assistant',
                text: `I couldn't find a task matching "${cmd.query}".`,
              },
              true
            );
            return;
          }
          await deleteTask(match.id);
          appendMessage(
            {
              sender: 'assistant',
              text: `Removed "${match.title}" from your tasks.`,
            },
            true
          );
          break;
        }

        case 'list_today': {
          const todayList = getTodayTasks(tasks, getTodayISO());
          if (todayList.length === 0) {
            appendMessage(
              { sender: 'assistant', text: `You have no tasks scheduled for today, ${firstName}.` },
              true
            );
            return;
          }
          const completed = todayList.filter((t) => t.status === 'done');
          const remaining = todayList.filter((t) => isUnfinishedStatus(t.status));

          const remainingText =
            remaining.length > 0
              ? remaining.map((t) => `${t.title} (${t.deadline_time})`).join(', ')
              : 'None';
          const completedText =
            completed.length > 0
              ? completed.map((t) => t.title).join(', ')
              : 'None';

          appendMessage(
            {
              sender: 'assistant',
              text: `Today's summary:\n• Remaining (${remaining.length}): ${remainingText}\n• Completed (${completed.length}): ${completedText}`,
            },
            true
          );
          break;
        }

        case 'list_pending': {
          const pendingList = getPendingOverdueTasks(tasks, getTodayISO());
          if (pendingList.length === 0) {
            appendMessage(
              { sender: 'assistant', text: 'You have no overdue tasks!' },
              true
            );
            return;
          }
          const summary = pendingList.map((t) => t.title).join(', ');
          appendMessage(
            {
              sender: 'assistant',
              text: `You have ${pendingList.length} overdue tasks: ${summary}.`,
            },
            true
          );
          break;
        }

        default: {
          appendMessage(
            {
              sender: 'assistant',
              text:
                aiReply ||
                'Try saying: "Add task buy groceries" or "What are my tasks today?".',
            },
            true
          );
        }
      }
    },
    [
      activeEditTask,
      appendMessage,
      deleteTask,
      draft,
      extendTask,
      finalizeTaskCreation,
      findMatchingTask,
      firstName,
      setTaskStatus,
      tasks,
      updateTask,
    ]
  );

  const activeQuickPhrases = useMemo(() => {
    if (activeEditTask) {
      return ['Every 5 min', 'Every 15 min', 'High priority', 'Tomorrow at 6 PM', 'Delete task', 'Cancel'];
    }
    if (!draft) return SAMPLE_VOICE_COMMANDS;
    switch (draft.step) {
      case 'due_date':
        return ['Today', 'Tomorrow', 'In 2 days', 'Next Monday', 'Cancel'];
      case 'deadline_time':
        return ['In 5 minutes', '9:00 AM', '12:00 PM', '3:00 PM', '6:00 PM', 'Cancel'];
      case 'priority':
        return ['High', 'Medium', 'Low', 'Cancel'];
      case 'reminder':
        return ['5 min before', '10 min before', '15 min before', '30 min before', 'No reminder', 'Cancel'];
    }
  }, [draft, activeEditTask]);

  const {
    isSupported,
    isListening,
    interimText,
    error,
    startListening,
    stopListening,
  } = useVoiceInput((text) => {
    void handleVoiceTranscript(text);
  });

  const scheduleAutoListen = useCallback(() => {
    if (!isSupported) return;
    if (autoListenTimerRef.current) clearTimeout(autoListenTimerRef.current);
    autoListenTimerRef.current = setTimeout(() => {
      startListening();
    }, 280);
  }, [isSupported, startListening]);

  useEffect(() => {
    autoListenRef.current = scheduleAutoListen;
  }, [scheduleAutoListen]);

  useEffect(() => {
    return () => {
      if (autoListenTimerRef.current) clearTimeout(autoListenTimerRef.current);
    };
  }, []);

  const hasConversation = messages.length > 0 || Boolean(interimText);

  // Start Edit Task voice flow when a task card is tapped in Today / Pending
  useEffect(() => {
    if (!editingTask) return;
    const taskToEdit = editingTask;
    const timer = setTimeout(() => {
      setEditingTask(null);
      setDraft(null);
      setActiveEditTask(taskToEdit);

      const reminderLabel =
        taskToEdit.reminder_interval_minutes > 0
          ? `reminder every ${taskToEdit.reminder_interval_minutes} min`
          : 'no reminder';

      appendMessage(
        {
          sender: 'assistant',
          text: `Editing "${taskToEdit.title}" (due ${taskToEdit.due_date} at ${taskToEdit.deadline_time}, ${taskToEdit.priority} priority, ${reminderLabel}). What would you like to update?`,
        },
        true,
        () => {
          if (isSupported) {
            scheduleAutoListen();
          } else {
            inputRef.current?.focus();
          }
        }
      );
    }, 0);
    return () => clearTimeout(timer);
  }, [appendMessage, editingTask, isSupported, scheduleAutoListen, setEditingTask]);

  // Execute one-breath "Hello App, ..." command immediately when triggered from WakeWordListener
  useEffect(() => {
    if (pendingWakeCommand === null) return;
    const cmdText = pendingWakeCommand;
    const timer = setTimeout(() => {
      setPendingWakeCommand(null);
      if (cmdText.trim()) {
        void handleVoiceTranscript(cmdText);
      } else {
        if (voiceRemindersEnabled) {
          voiceService.speakText("Yes, I'm listening.", undefined, () => {
            if (isSupported) {
              scheduleAutoListen();
            } else {
              inputRef.current?.focus();
            }
          });
        } else if (isSupported) {
          scheduleAutoListen();
        } else {
          inputRef.current?.focus();
        }
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [
    handleVoiceTranscript,
    isSupported,
    pendingWakeCommand,
    scheduleAutoListen,
    setPendingWakeCommand,
    voiceRemindersEnabled,
  ]);

  const handleMicPress = () => {
    void triggerMediumHaptic();
    if (isListening) {
      stopListening();
    } else if (isSupported) {
      voiceService.stop();
      startListening();
    } else {
      voiceService.stop();
      inputRef.current?.focus();
    }
  };

  const handleSendChatInput = () => {
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    setChatInput('');
    void handleVoiceTranscript(trimmed);
  };

  const todayCount = useMemo(
    () => getTodayTasks(tasks, getTodayISO()).filter((t) => isUnfinishedStatus(t.status)).length,
    [tasks]
  );
  const overdueCount = useMemo(
    () => getPendingOverdueTasks(tasks, getTodayISO()).length,
    [tasks]
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <FallingBallsBackground isListening={isListening} screenHeight={height} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardWrap}>
        <Animated.View
          key={slideKey}
          entering={SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
          style={[styles.container, { maxWidth: contentMaxWidth }]}>
        {/* Minimal Corner Icons Header */}
        <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
          <View style={styles.cornerGroup}>
            <Pressable
              onPress={() => {
                void triggerLightHaptic();
                router.push('/(tabs)/today');
              }}
              style={[
                styles.cornerIconBtn,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Open Today's tasks">
              <Ionicons name="checkbox-outline" size={20} color={theme.text} />
              {todayCount > 0 && (
                <View style={[styles.badgeDot, { backgroundColor: theme.primary }]}>
                  <Text style={styles.badgeText}>{todayCount}</Text>
                </View>
              )}
            </Pressable>

            <Pressable
              onPress={() => {
                void triggerLightHaptic();
                router.push('/(tabs)/pending');
              }}
              style={[
                styles.cornerIconBtn,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Open Pending overdue tasks">
              <Ionicons name="layers-outline" size={20} color={theme.text} />
              {overdueCount > 0 && (
                <View style={[styles.badgeDot, { backgroundColor: theme.error }]}>
                  <Text style={styles.badgeText}>{overdueCount}</Text>
                </View>
              )}
            </Pressable>
          </View>

          <Text
            numberOfLines={1}
            style={[
              Typography.caption,
              styles.headerTitle,
              { color: theme.textSecondary },
            ]}>
            {isThinking
              ? 'Thinking...'
              : draft
                ? STEP_LABELS[draft.step]
                : geminiEnabled
                  ? 'VoiceCue • Gemini'
                  : 'VoiceCue'}
          </Text>

          <Pressable
            onPress={() => {
              void triggerLightHaptic();
              router.push('/(tabs)/settings');
            }}
            style={[
              styles.cornerIconBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open Settings">
            <Ionicons name="settings-outline" size={20} color={theme.text} />
          </Pressable>
        </View>

        {!hasConversation ? (
          /* Centered Large AI Orb Hero */
          <View
            style={[
              styles.centerHero,
              {
                paddingHorizontal: horizontalPadding,
                gap: isShortScreen ? Spacing.sm : Spacing.lg,
              },
            ]}>
            <Text style={[Typography.title, { color: theme.text, textAlign: 'center' }]}>
              Hi {firstName}
            </Text>
            <AnimatedVoiceOrb
              isListening={isListening}
              onPress={handleMicPress}
              compact={isShortScreen || isCompact}
            />
            <EqualizerBars isListening={isListening} />
            {isListening || draft || tasks.length === 0 ? (
              <Text
                style={[
                  Typography.caption,
                  { color: theme.textSecondary, textAlign: 'center' },
                ]}>
                {isListening
                  ? 'Listening... speak now'
                  : draft
                    ? `Setting "${draft.title}"`
                    : 'Tap the mic or type below to add your first task'}
              </Text>
            ) : null}
          </View>
        ) : (
          <>
            {/* Compact Orb + Chat Stream once conversation starts */}
            <View style={styles.orbStageMinimal}>
              <AnimatedVoiceOrb
                isListening={isListening}
                onPress={handleMicPress}
                compact
              />
              <EqualizerBars isListening={isListening} />
            </View>

            <ScrollView
              ref={scrollRef}
              style={styles.chatScroll}
              contentContainerStyle={[
                styles.chatContent,
                { paddingHorizontal: horizontalPadding },
              ]}
              showsVerticalScrollIndicator={false}>
              {messages.map((msg) => {
                const isUser = msg.sender === 'user';
                return (
                  <Animated.View
                    key={msg.id}
                    entering={FadeInDown.duration(220)}
                    style={[
                      styles.bubbleRow,
                      isUser ? styles.bubbleRowRight : styles.bubbleRowLeft,
                    ]}>
                    <View
                      style={[
                        styles.bubble,
                        { maxWidth: isTablet ? '72%' : '86%' },
                        !isUser && Shadows.sm,
                        isUser
                          ? { backgroundColor: theme.primary }
                          : {
                              backgroundColor: theme.surface,
                              borderColor: theme.border,
                              borderWidth: 1,
                            },
                      ]}>
                      <Text
                        style={[
                          Typography.body,
                          { color: isUser ? '#FFFFFF' : theme.text },
                        ]}>
                        {msg.text}
                      </Text>

                      {msg.task && (
                        <Card
                          style={[
                            styles.inlineTask,
                            {
                              backgroundColor: theme.surfaceSecondary,
                              borderColor: theme.border,
                            },
                          ]}>
                          <View style={styles.inlineTaskRow}>
                            <Ionicons
                              name="checkmark-circle"
                              size={16}
                              color={theme.success}
                            />
                            <Text
                              style={[
                                Typography.caption,
                                { color: theme.text, flex: 1, fontWeight: '700' },
                              ]}>
                              {msg.task.title}
                            </Text>
                          </View>
                          <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                            {msg.task.due_date} • {msg.task.deadline_time} •{' '}
                            {msg.task.priority.toUpperCase()}
                          </Text>
                        </Card>
                      )}
                    </View>
                  </Animated.View>
                );
              })}

              {interimText ? (
                <View style={[styles.bubbleRow, styles.bubbleRowRight]}>
                  <View
                    style={[
                      styles.bubble,
                      {
                        backgroundColor: theme.primarySoft,
                        borderColor: theme.primary,
                        borderWidth: 1,
                      },
                    ]}>
                    <Text style={[Typography.body, { color: theme.primary }]}>
                      {interimText}...
                    </Text>
                  </View>
                </View>
              ) : null}
            </ScrollView>
          </>
        )}

        {/* Bottom Quick Phrases + Inline Chat Bar */}
        <View
          style={[
            styles.voiceDock,
            {
              backgroundColor: theme.surface,
              borderTopColor: theme.border,
              paddingHorizontal: horizontalPadding,
            },
          ]}>
          {error && (
            <Text style={[Typography.caption, { color: theme.warning, textAlign: 'center' }]}>
              {error}
            </Text>
          )}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}>
            {activeQuickPhrases.map((phrase) => (
              <Chip
                key={phrase}
                label={phrase}
                onPress={() => {
                  void triggerLightHaptic();
                  void handleVoiceTranscript(phrase);
                }}
              />
            ))}
          </ScrollView>

          <View
            style={[
              styles.chatInputRow,
              { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
            ]}>
            <TextInput
              ref={inputRef}
              value={chatInput}
              onChangeText={setChatInput}
              onFocus={() => {
                setTimeout(() => {
                  scrollRef.current?.scrollToEnd({ animated: true });
                }, 120);
              }}
              onSubmitEditing={handleSendChatInput}
              returnKeyType="send"
              placeholder={
                isSupported
                  ? 'Tap orb to speak, or type here...'
                  : 'Tap keyboard mic or type a command...'
              }
              placeholderTextColor={theme.textMuted}
              style={[
                Typography.body,
                styles.chatInput,
                { color: theme.text },
                Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
              ]}
            />
            <Pressable
              onPress={handleSendChatInput}
              disabled={!chatInput.trim()}
              style={[
                styles.sendBtn,
                {
                  backgroundColor: chatInput.trim()
                    ? theme.primary
                    : theme.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Send command">
              <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </Animated.View>
      </KeyboardAvoidingView>

      <NotificationPermissionModal
        visible={showPermissionModal}
        onAllow={() => {
          setShowPermissionModal(false);
          void notificationService.requestPermission().then((granted) => {
            if (granted) {
              void notificationService.rebuildAllReminders(tasks);
            }
          });
        }}
        onNotNow={() => setShowPermissionModal(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    alignItems: 'center',
    overflow: 'hidden',
  },
  keyboardWrap: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    alignItems: 'center',
  },
  ballsLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  container: {
    flex: 1,
    width: '100%',
    minHeight: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  headerTitle: {
    flexShrink: 1,
    textAlign: 'center',
  },
  cornerGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  cornerIconBtn: {
    width: 42,
    height: 42,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  centerHero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
    paddingHorizontal: Spacing.xl,
  },
  orbStageMinimal: {
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  orbTouch: {
    width: 176,
    height: 176,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbHalo: {
    position: 'absolute',
    width: 138,
    height: 138,
    borderRadius: Radius.full,
  },
  orbitRing: {
    position: 'absolute',
    width: 158,
    height: 158,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  orbitNode: {
    width: 11,
    height: 11,
    borderRadius: 6,
    marginTop: -6,
  },
  orbCore: {
    width: 112,
    height: 112,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  orbHighlight: {
    position: 'absolute',
    top: 14,
    left: 22,
    width: 36,
    height: 18,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  orbInnerGlow: {
    position: 'absolute',
    bottom: 10,
    right: 16,
    width: 42,
    height: 20,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  eqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 26,
  },
  eqBar: {
    width: 4,
    borderRadius: Radius.full,
  },
  chatScroll: {
    flex: 1,
    minHeight: 0,
  },
  chatContent: {
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  bubbleRow: {
    flexDirection: 'row',
  },
  bubbleRowLeft: {
    justifyContent: 'flex-start',
  },
  bubbleRowRight: {
    justifyContent: 'flex-end',
  },
  bubble: {
    maxWidth: '84%',
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    gap: 6,
  },
  inlineTask: {
    padding: Spacing.sm,
    gap: 4,
    marginTop: 2,
  },
  inlineTaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  voiceDock: {
    borderTopWidth: 1,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  chipsScroll: {
    gap: Spacing.sm,
  },
  chatInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: 1,
    paddingLeft: Spacing.base,
    paddingRight: 6,
    paddingVertical: 6,
  },
  chatInput: {
    flex: 1,
    paddingVertical: 4,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
