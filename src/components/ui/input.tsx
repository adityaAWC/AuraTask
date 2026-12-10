import { ReactNode, useState } from 'react';
import {
  Platform,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';

import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type InputProps = TextInputProps & {
  label?: string;
  error?: string;
  leftIcon?: ReactNode;
  rightElement?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
};

export function Input({
  label,
  error,
  leftIcon,
  rightElement,
  containerStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}: InputProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label && (
        <Text style={[Typography.caption, styles.label, { color: theme.textSecondary }]}>
          {label}
        </Text>
      )}
      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: theme.surfaceSecondary,
            borderColor: error
              ? theme.error
              : focused
                ? theme.borderFocus
                : theme.border,
          },
        ]}>
        {leftIcon}
        <TextInput
          placeholderTextColor={theme.textMuted}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            Typography.body,
            styles.input,
            { color: theme.text },
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
            style,
          ]}
          {...rest}
        />
        {rightElement}
      </View>
      {error && (
        <Text style={[Typography.caption, { color: theme.error }]}>{error}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.xs,
    width: '100%',
  },
  label: {
    marginLeft: 2,
  },
  inputBox: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1.5,
  },
  input: {
    flex: 1,
    paddingVertical: Platform.OS === 'web' ? 10 : 8,
  },
});
