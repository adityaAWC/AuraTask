import { Platform, ViewStyle } from 'react-native';

export const FontFamily = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

export const Palette = {
  indigo50: '#EEF2FF',
  indigo100: '#E0E7FF',
  indigo500: '#6366F1',
  indigo600: '#4F46E5',
  indigo700: '#4338CA',
  indigo950: '#1E1B4B',

  red50: '#FEF2F2',
  red500: '#EF4444',
  red600: '#DC2626',
  red950: '#450A0A',

  amber50: '#FFFBEB',
  amber500: '#F59E0B',
  amber600: '#D97706',
  amber950: '#451A03',

  emerald50: '#ECFDF5',
  emerald500: '#10B981',
  emerald600: '#059669',
  emerald950: '#022C22',

  slate50: '#F8FAFC',
  slate100: '#F1F5F9',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
  slate400: '#94A3B8',
  slate500: '#64748B',
  slate600: '#475569',
  slate700: '#334155',
  slate800: '#1E293B',
  slate900: '#0F172A',
  slate950: '#020617',

  white: '#FFFFFF',
  black: '#000000',
} as const;

export const Colors = {
  light: {
    background: Palette.slate50,
    surface: Palette.white,
    surfaceSecondary: Palette.slate100,
    surfaceElevated: Palette.white,
    text: Palette.slate900,
    textSecondary: Palette.slate600,
    textMuted: Palette.slate400,
    textInverse: Palette.white,
    primary: Palette.indigo600,
    primarySoft: Palette.indigo50,
    border: Palette.slate200,
    borderFocus: Palette.indigo500,
    success: Palette.emerald600,
    successSoft: Palette.emerald50,
    warning: Palette.amber600,
    warningSoft: Palette.amber50,
    error: Palette.red600,
    errorSoft: Palette.red50,
    priority: {
      high: { color: Palette.red500, bg: Palette.red50, border: '#FECACA' },
      medium: { color: Palette.amber500, bg: Palette.amber50, border: '#FDE68A' },
      low: { color: Palette.emerald500, bg: Palette.emerald50, border: '#A7F3D0' },
    },
    tabBar: Palette.white,
    tabBarBorder: Palette.slate200,
  },
  dark: {
    background: Palette.slate950,
    surface: Palette.slate900,
    surfaceSecondary: Palette.slate800,
    surfaceElevated: Palette.slate800,
    text: Palette.slate50,
    textSecondary: Palette.slate400,
    textMuted: Palette.slate500,
    textInverse: Palette.slate950,
    primary: Palette.indigo500,
    primarySoft: 'rgba(99, 102, 241, 0.16)',
    border: Palette.slate800,
    borderFocus: Palette.indigo500,
    success: Palette.emerald500,
    successSoft: 'rgba(16, 185, 129, 0.14)',
    warning: Palette.amber500,
    warningSoft: 'rgba(245, 158, 11, 0.14)',
    error: Palette.red500,
    errorSoft: 'rgba(239, 68, 68, 0.14)',
    priority: {
      high: { color: Palette.red500, bg: 'rgba(239, 68, 68, 0.16)', border: 'rgba(239, 68, 68, 0.32)' },
      medium: { color: Palette.amber500, bg: 'rgba(245, 158, 11, 0.16)', border: 'rgba(245, 158, 11, 0.32)' },
      low: { color: Palette.emerald500, bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(16, 185, 129, 0.32)' },
    },
    tabBar: Palette.slate900,
    tabBarBorder: Palette.slate800,
  },
} as const;

export type AppTheme = (typeof Colors)['light'] | (typeof Colors)['dark'];

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 9999,
} as const;

export const Typography = {
  display: {
    fontFamily: FontFamily.bold,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.6,
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontFamily: FontFamily.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: FontFamily.regular,
    fontSize: 15,
    lineHeight: 22,
  },
  bodyMedium: {
    fontFamily: FontFamily.medium,
    fontSize: 15,
    lineHeight: 22,
  },
  bodySemiBold: {
    fontFamily: FontFamily.semiBold,
    fontSize: 15,
    lineHeight: 22,
  },
  caption: {
    fontFamily: FontFamily.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  micro: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.4,
  },
} as const;

export const Shadows: Record<'sm' | 'md' | 'lg', ViewStyle> = {
  sm: Platform.select({
    web: { boxShadow: '0px 2px 6px rgba(15, 23, 42, 0.06)' } as ViewStyle,
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 6,
      elevation: 2,
    },
  }),
  md: Platform.select({
    web: { boxShadow: '0px 8px 20px rgba(15, 23, 42, 0.08)' } as ViewStyle,
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.08,
      shadowRadius: 16,
      elevation: 4,
    },
  }),
  lg: Platform.select({
    web: { boxShadow: '0px 14px 28px rgba(79, 70, 229, 0.24)' } as ViewStyle,
    default: {
      shadowColor: '#4F46E5',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.24,
      shadowRadius: 18,
      elevation: 8,
    },
  }),
};

export const MaxContentWidth = 720;
