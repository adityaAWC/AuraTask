import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Radius, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type AvatarProps = {
  name: string;
  uri?: string;
  size?: number;
};

export function Avatar({ name, uri, size = 48 }: AvatarProps) {
  const theme = useTheme();
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'U';

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: Radius.full }}
        contentFit="cover"
      />
    );
  }

  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: Radius.full,
          backgroundColor: theme.primarySoft,
        },
      ]}>
      <Text
        style={[
          Typography.subtitle,
          { color: theme.primary, fontSize: Math.round(size * 0.38) },
        ]}>
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
