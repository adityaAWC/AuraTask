import { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { triggerLightHaptic } from '@/utils/haptics';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function Chip({
  label,
  selected = false,
  onPress,
  color,
  backgroundColor,
  borderColor,
  icon,
  style,
}: ChipProps) {
  const theme = useTheme();

  const resolvedBg =
    backgroundColor ?? (selected ? theme.primarySoft : theme.surfaceSecondary);
  const resolvedColor = color ?? (selected ? theme.primary : theme.textSecondary);
  const resolvedBorder =
    borderColor ?? (selected ? theme.primary : 'transparent');

  const content = (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: resolvedBg,
          borderColor: resolvedBorder,
        },
        style,
      ]}>
      {icon}
      <Text style={[Typography.caption, { color: resolvedColor, fontWeight: '600' }]}>
        {label}
      </Text>
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={() => {
        void triggerLightHaptic();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
});
