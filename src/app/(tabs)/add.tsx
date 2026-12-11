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
import { rememberTask, useVoiceActions } from '@/hooks/use-voice-actions';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';
import { useVoiceInput } from '@/hooks/use-voice-input';
import { aiService } from '@/services/aiService';
import { notificationService } from '@/services/notificationService';
import {
  extractWakeWordCommand,
  parseDateAnswer,
  parseIntervalAnswer,
  parsePriorityAnswer,
  parseTimeAnswer,
} from '@/services/voiceCommandParser';
import { voiceService } from '@/services/voiceService';
import { Priority, Task } from '@/types';
import { triggerLightHaptic, triggerMediumHaptic } from '@/utils/haptics';
import { micState } from '@/utils/mic-state';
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
    createTask,
  } = useTasks();
  const { runCommand } = useVoiceActions();

  const firstName = user?.name?.trim().split(' ')[0] || 'there';

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const autoListenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoListenRef = useRef<() => void>(() => { });
  const [chatInput, setChatInput] = useState('');
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [micRequested, setMicRequested] = useState(false);
  const geminiEnabled = aiService.isGeminiConfigured();
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  useFocusEffect(
    useCallback(() => {
      setSlideKey((prev) => prev + 1);
      return () => {
        setMessages([]);
        setDraft(null);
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
      if (data.due_date < getTodayISO()) {
        appendMessage(
          {
            sender: 'assistant',
            text: `You can't schedule "${data.title}" in the past (${data.due_date}). Please choose today or a future date.`,
          },
          true
        );
        return;
      }
      const created = await createTask(data);
      rememberTask(created.id);
      const reminderText =
        created.reminder_interval_minutes > 0
          ? `reminder before ${created.reminder_interval_minutes} min`
          : 'no reminder';
      appendMessage(
        {
          sender: 'assistant',
          text: `All set, ${firstName}! Scheduled "${created.title}" for ${created.due_date} at ${created.deadline_time} (${created.priority} priority, ${reminderText}).`,
          task: created,
        },
        true
      );
      const granted = await notificationService.hasPermission();
      if (!granted) setShowPermissionModal(true);
    },
    [appendMessage, createTask, firstName]
  );

  const handleVoiceTranscript = useCallback(
    async (rawTranscript: string) => {
      const wake = extractWakeWordCommand(rawTranscript);
      const transcript = wake.matched ? wake.command : rawTranscript;

      // Only "hello app" was said: it is a wake call, not a task or a chat message
      if (wake.matched && !transcript.trim()) return;

      appendMessage({ sender: 'user', text: transcript });
      const lower = transcript.trim().toLowerCase();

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
      const result = await runCommand(
        transcript,
        messages.slice(-6).map((m) => ({ sender: m.sender, text: m.text }))
      ).finally(() => setIsThinking(false));

      appendMessage(
        { sender: 'assistant', text: result.text, task: result.task },
        true,
        result.autoListen ? () => autoListenRef.current() : undefined
      );
      if (result.needsNotificationPermission) setShowPermissionModal(true);
    },
    [appendMessage, draft, finalizeTaskCreation, messages, runCommand]
  );

  const activeQuickPhrases = useMemo(() => {
    if (!draft) return SAMPLE_VOICE_COMMANDS;
    switch (draft.step) {
      case 'due_date':
        return ['Today', 'Tomorrow', 'In 2 days', 'Next Monday', 'Cancel'];
      case 'deadline_time':
        return ['In 5 minutes', '9:00 AM', '12:00 PM', '3:00 PM', '6:00 PM', 'Cancel'];
      case 'priority':
        return ['Critical', 'Medium', 'Low', 'Cancel'];
      case 'reminder':
        return ['5 min before', '10 min before', '15 min before', '30 min before', 'No reminder', 'Cancel'];
    }
  }, [draft]);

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

  // Tell the wake-word listener when this screen is using (or about to use) the mic
  useEffect(() => {
    micState.set(micRequested || isListening || isThinking || Boolean(draft));
  }, [micRequested, isListening, isThinking, draft]);

  useEffect(() => {
    return () => micState.set(false);
  }, []);

  const scheduleAutoListen = useCallback(() => {
    if (!isSupported) return;
    if (autoListenTimerRef.current) clearTimeout(autoListenTimerRef.current);
    setMicRequested(true); // pause the wake listener first, so two recognizers never collide
    autoListenTimerRef.current = setTimeout(() => {
      startListening();
    }, 450);
    setTimeout(() => setMicRequested(false), 3000);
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
      setMicRequested(true); // pause the wake listener first
      setTimeout(() => startListening(), 450);
      setTimeout(() => setMicRequested(false), 3000);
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
                    ? 'AuraTask • Gemini'
                    : 'AuraTask'}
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

                {isListening && interimText ? (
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