import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type ViewStyle,
} from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';

import { AppText } from './AppText';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  numberOfLines?: number;
  style?: ViewStyle;
}

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  compact = false,
  numberOfLines = 1,
  style,
}: AppButtonProps) {
  const { theme } = useFinance();

  const bgByVariant: Record<ButtonVariant, string> = {
    primary: theme.primary,
    secondary: theme.primarySoft,
    outline: 'transparent',
    danger: theme.dangerSoft,
    ghost: 'transparent',
  };

  const borderByVariant: Record<ButtonVariant, string> = {
    primary: theme.primary,
    secondary: theme.primarySoft,
    outline: theme.borderStrong,
    danger: theme.dangerSoft,
    ghost: 'transparent',
  };

  const fgByVariant: Record<ButtonVariant, string> = {
    primary: theme.onPrimary,
    secondary: theme.primaryDark,
    outline: theme.text,
    danger: theme.danger,
    ghost: theme.primary,
  };

  const fg = fgByVariant[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : styles.regular,
        {
          backgroundColor: bgByVariant[variant],
          borderColor: borderByVariant[variant],
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={compact ? 17 : 20} color={fg} /> : null}
          <AppText
            variant={compact ? 'captionBold' : 'bodyBold'}
            style={{ color: fg }}
            numberOfLines={numberOfLines}
          >
            {label}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.two,
  },
  regular: {
    minHeight: 50,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
  },
  compact: {
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
});
