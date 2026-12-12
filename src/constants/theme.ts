import { Platform } from 'react-native';

export interface AppTheme {
  isDark: boolean;
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceSubtle: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  onPrimary: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  cardAccent: string;
  cardAccentSoft: string;
  tabBarBg: string;
  tabBarBorder: string;
}

export const LightTheme: AppTheme = {
  isDark: false,
  background: '#F5F8F6',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSubtle: '#EDF3F0',
  border: '#DFE8E3',
  borderStrong: '#C5D5CD',
  text: '#11221C',
  textSecondary: '#475952',
  textMuted: '#6E7F78',
  primary: '#0E9F77',
  primaryDark: '#0A7B5C',
  primarySoft: '#E3F7F0',
  onPrimary: '#FFFFFF',
  income: '#059669',
  incomeSoft: '#DCFCE7',
  expense: '#C2410C',
  expenseSoft: '#FFEDD5',
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  cardAccent: '#6D28D9',
  cardAccentSoft: '#F3E8FF',
  tabBarBg: '#FFFFFF',
  tabBarBorder: '#DFE8E3',
};

export const DarkThemeColors: AppTheme = {
  isDark: true,
  background: '#0D1411',
  surface: '#16211D',
  surfaceElevated: '#1C2B25',
  surfaceSubtle: '#1E2D27',
  border: '#273A33',
  borderStrong: '#385248',
  text: '#F1F7F4',
  textSecondary: '#BACAC3',
  textMuted: '#899E95',
  primary: '#22C593',
  primaryDark: '#10B981',
  primarySoft: '#12382B',
  onPrimary: '#082219',
  income: '#34D399',
  incomeSoft: '#11382A',
  expense: '#FB923C',
  expenseSoft: '#3A2312',
  success: '#4ADE80',
  successSoft: '#123822',
  warning: '#FBBF24',
  warningSoft: '#3B2C10',
  danger: '#F87171',
  dangerSoft: '#3D1719',
  cardAccent: '#A78BFA',
  cardAccentSoft: '#2B1E4A',
  tabBarBg: '#121B18',
  tabBarBorder: '#24352E',
};

// Compatibilidade com helpers do template Expo caso algum componente interno utilize
export const Colors = {
  light: {
    ...LightTheme,
    backgroundElement: LightTheme.surfaceSubtle,
    backgroundSelected: LightTheme.primarySoft,
  },
  dark: {
    ...DarkThemeColors,
    backgroundElement: DarkThemeColors.surfaceSubtle,
    backgroundSelected: DarkThemeColors.primarySoft,
  },
};

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, serif',
    rounded: 'system-ui, sans-serif',
    mono: 'ui-monospace, monospace',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const MaxContentWidth = 760;
export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
