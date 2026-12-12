import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import type { DueStatusInfo } from '@/utils/financeRules';

import { AppText } from './AppText';

export function StatusBadge({ status }: { status: DueStatusInfo }) {
  const { theme } = useFinance();

  const palette = {
    paid: {
      bg: theme.successSoft,
      fg: theme.success,
      icon: 'checkmark-circle' as const,
    },
    overdue: {
      bg: theme.dangerSoft,
      fg: theme.danger,
      icon: 'alert-circle' as const,
    },
    due_today: {
      bg: theme.warningSoft,
      fg: theme.warning,
      icon: 'time' as const,
    },
    due_soon: {
      bg: theme.expenseSoft,
      fg: theme.expense,
      icon: 'notifications-outline' as const,
    },
    upcoming: {
      bg: theme.surfaceSubtle,
      fg: theme.textSecondary,
      icon: 'calendar-outline' as const,
    },
  }[status.code];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Ionicons name={palette.icon} size={14} color={palette.fg} />
      <AppText variant="label" style={{ color: palette.fg }}>
        {status.label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
});
