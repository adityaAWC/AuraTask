import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useVoiceToast } from '@/utils/voice-toast';

export function VoiceToast() {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const message = useVoiceToast();

    if (!message) return null;

    return (
        <Animated.View
            entering={FadeInUp.duration(200)}
            pointerEvents="none"
            style={[styles.wrap, { top: insets.top + Spacing.sm }]}>
            <View
                style={[
                    styles.toast,
                    Shadows.lg,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                ]}>
                <Ionicons name="mic" size={16} color={theme.primary} />
                <Text
                    numberOfLines={5}
                    style={[Typography.caption, { color: theme.text, flex: 1 }]}>
                    {message}
                </Text>
            </View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        position: 'absolute',
        left: Spacing.base,
        right: Spacing.base,
        alignItems: 'center',
        zIndex: 1000,
    },
    toast: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
        borderWidth: 1,
        borderRadius: Radius.lg,
        paddingHorizontal: Spacing.base,
        paddingVertical: Spacing.md,
        maxWidth: 520,
    },
});