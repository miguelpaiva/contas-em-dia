import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';

import { useFinance } from '@/context/FinanceContext';

export type TextVariant =
  | 'hero'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'body'
  | 'bodyBold'
  | 'caption'
  | 'captionBold'
  | 'label';

export type TextTone =
  | 'default'
  | 'secondary'
  | 'muted'
  | 'primary'
  | 'income'
  | 'expense'
  | 'danger'
  | 'warning'
  | 'success'
  | 'onPrimary';

interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
}

const BASE_TYPOGRAPHY: Record<TextVariant, { size: number; lineHeight: number; weight: TextStyle['fontWeight'] }> = {
  hero: { size: 30, lineHeight: 36, weight: '700' },
  h1: { size: 24, lineHeight: 30, weight: '700' },
  h2: { size: 19, lineHeight: 25, weight: '700' },
  h3: { size: 17, lineHeight: 23, weight: '600' },
  body: { size: 15, lineHeight: 22, weight: '400' },
  bodyBold: { size: 15, lineHeight: 22, weight: '600' },
  caption: { size: 13, lineHeight: 18, weight: '400' },
  captionBold: { size: 13, lineHeight: 18, weight: '600' },
  label: { size: 12, lineHeight: 16, weight: '600' },
};

export function AppText({
  variant = 'body',
  tone = 'default',
  style,
  children,
  ...rest
}: AppTextProps) {
  const { theme, settings } = useFinance();
  const scale = settings.largeText ? 1.16 : 1;
  const spec = BASE_TYPOGRAPHY[variant];

  const colorMap: Record<TextTone, string> = {
    default: theme.text,
    secondary: theme.textSecondary,
    muted: theme.textMuted,
    primary: theme.primary,
    income: theme.income,
    expense: theme.expense,
    danger: theme.danger,
    warning: theme.warning,
    success: theme.success,
    onPrimary: theme.onPrimary,
  };

  return (
    <Text
      style={[
        {
          color: colorMap[tone],
          fontSize: Math.round(spec.size * scale),
          lineHeight: Math.round(spec.lineHeight * scale),
          fontWeight: spec.weight,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}
