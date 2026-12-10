import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Radius, Shadows } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type AppLogoProps = {
  size?: number;
};

export function AppLogo({ size = 76 }: AppLogoProps) {
  const theme = useTheme();
  const badgeSize = Math.round(size * 0.36);

  return (
    <View style={[styles.wrapper, { width: size + 16, height: size + 16 }]}>
      <View
        style={[
          styles.halo,
          {
            width: size + 14,
            height: size + 14,
            backgroundColor: theme.primarySoft,
          },
        ]}
      />
      <View
        style={[
          styles.core,
          Shadows.lg,
          {
            width: size,
            height: size,
            borderRadius: Math.round(size * 0.3),
            backgroundColor: theme.primary,
          },
        ]}>
        <View style={styles.gloss} />
        <Ionicons
          name="checkmark-done"
          size={Math.round(size * 0.46)}
          color="#FFFFFF"
        />
      </View>

      <View
        style={[
          styles.voiceBadge,
          {
            width: badgeSize,
            height: badgeSize,
            backgroundColor: theme.success,
            borderColor: theme.background,
          },
        ]}>
        <Ionicons
          name="mic"
          size={Math.round(badgeSize * 0.56)}
          color="#FFFFFF"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    borderRadius: Radius.full,
  },
  core: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  gloss: {
    position: 'absolute',
    top: 6,
    left: 10,
    width: '45%',
    height: '22%',
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  voiceBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    borderRadius: Radius.full,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
