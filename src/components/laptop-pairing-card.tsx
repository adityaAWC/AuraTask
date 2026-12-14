import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, ToastAndroid, View } from 'react-native';

import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTasks } from '@/context/tasks-context';
import { useTheme } from '@/hooks/use-theme';
import {
    CODE_LENGTH,
    clearPairCode,
    getPairCode,
    normalizeCode,
    sendToLaptop,
    setPairCode,
    syncTasksToLaptop,
} from '@/services/laptopSync';

export function LaptopPairingCard() {
    const theme = useTheme();
    const { tasks } = useTasks();
    const [paired, setPaired] = useState(false);
    const [input, setInput] = useState('');
    const [message, setMessage] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const showPhoneToast = (msg: string) => {
        if (Platform.OS === 'android') {
            ToastAndroid.show(msg, ToastAndroid.SHORT);
        } else {
            Alert.alert('Laptop Pairing', msg);
        }
    };

    useEffect(() => {
        const check = () => {
            void getPairCode().then((code) => {
                setPaired((prev) => {
                    if (prev && !code) {
                        const msg = 'Laptop disconnected. Enter the new 16-character code.';
                        setMessage(msg);
                        showPhoneToast(msg);
                    }
                    return Boolean(code);
                });
            });
        };
        check();
        const timer = setInterval(check, 3000);
        return () => clearInterval(timer);
    }, []);

    const handlePair = async () => {
        const code = normalizeCode(input);
        if (code.length !== CODE_LENGTH) {
            setMessage('Enter the 16-character code shown on your laptop.');
            return;
        }
        await setPairCode(code);
        setPaired(true);
        setInput('');
        setMessage('Connected! Syncing tasks to your laptop...');
        showPhoneToast('Laptop connected!');
        void syncTasksToLaptop(tasks);
    };

    const handleTest = async () => {
        setBusy(true);
        const ok = await sendToLaptop({
            title: 'AuraTask',
            message: 'Test alert from your phone',
        });
        setBusy(false);
        const msg = ok ? 'Connected: Test sent to laptop.' : 'Not connected: Could not reach laptop.';
        setMessage(msg);
        showPhoneToast(msg);
    };

    const handleUnpair = async () => {
        await clearPairCode();
        setPaired(false);
        setMessage(null);
    };

    return (
        <View
            style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <View style={styles.header}>
                <View style={styles.titleWrap}>
                    <Text style={[Typography.body, { color: theme.text, fontWeight: '600' }]}>
                        Laptop alerts
                    </Text>
                    <View style={styles.statusRow}>
                        <View
                            style={[
                                styles.dot,
                                { backgroundColor: paired ? theme.success : theme.textMuted },
                            ]}
                        />
                        <Text style={[Typography.caption, { color: theme.textSecondary }]}>
                            {paired ? 'Paired' : 'Not paired'}
                        </Text>
                    </View>
                </View>

                {paired ? (
                    <View style={styles.actions}>
                        <Pressable
                            onPress={handleTest}
                            disabled={busy}
                            hitSlop={8}
                            accessibilityRole="button">
                            <Text
                                style={[
                                    Typography.caption,
                                    { color: theme.primary, fontWeight: '600', opacity: busy ? 0.5 : 1 },
                                ]}>
                                {busy ? 'Sending' : 'Test'}
                            </Text>
                        </Pressable>
                        <Pressable onPress={handleUnpair} hitSlop={8} accessibilityRole="button">
                            <Text style={[Typography.caption, { color: theme.error, fontWeight: '600' }]}>
                                Unpair
                            </Text>
                        </Pressable>
                    </View>
                ) : null}
            </View>

            {!paired ? (
                <View style={styles.inputRow}>
                    <TextInput
                        value={input}
                        onChangeText={setInput}
                        placeholder="Code from laptop"
                        placeholderTextColor={theme.textMuted}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={24}
                        style={[
                            Typography.body,
                            styles.input,
                            {
                                color: theme.text,
                                backgroundColor: theme.surfaceSecondary,
                                borderColor: theme.border,
                            },
                        ]}
                    />
                    <Pressable
                        onPress={handlePair}
                        style={[styles.pairBtn, { backgroundColor: theme.primary }]}
                        accessibilityRole="button">
                        <Text style={styles.pairText}>Pair</Text>
                    </Pressable>
                </View>
            ) : null}

            {message ? (
                <Text style={[Typography.caption, { color: theme.textSecondary }]}>{message}</Text>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        borderWidth: 1,
        borderRadius: Radius.lg,
        padding: Spacing.base,
        gap: Spacing.sm,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    titleWrap: {
        gap: 2,
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 4,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.base,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
    },
    input: {
        flex: 1,
        borderWidth: 1,
        borderRadius: Radius.full,
        paddingHorizontal: Spacing.base,
        paddingVertical: Spacing.sm,
        letterSpacing: 1,
    },
    pairBtn: {
        borderRadius: Radius.full,
        paddingHorizontal: Spacing.base,
        paddingVertical: Spacing.sm + 2,
    },
    pairText: {
        color: '#FFFFFF',
        fontWeight: '600',
    },
});