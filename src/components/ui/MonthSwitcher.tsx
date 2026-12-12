import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import { getCurrentMonthKey } from '@/utils/dates';

import { AppText } from './AppText';

export function MonthSwitcher() {
  const { theme, currentMonth, monthLabel, shiftMonth, goToCurrentMonth } =
    useFinance();
  const isCurrent = currentMonth === getCurrentMonthKey();

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.pill,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
        ]}
      >
        <Pressable
          onPress={() => shiftMonth(-1)}
          accessibilityLabel="Mês anterior"
          style={({ pressed }) => [
            styles.arrowBtn,
            {
              backgroundColor: theme.surfaceSubtle,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons name="chevron-back" size={20} color={theme.text} />
        </Pressable>

        <View style={styles.centerLabel}>
          <AppText variant="h3" numberOfLines={1}>
            {monthLabel}
          </AppText>
        </View>

        <Pressable
          onPress={() => shiftMonth(1)}
          accessibilityLabel="Próximo mês"
          style={({ pressed }) => [
            styles.arrowBtn,
            {
              backgroundColor: theme.surfaceSubtle,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons name="chevron-forward" size={20} color={theme.text} />
        </Pressable>
      </View>

      {!isCurrent ? (
        <Pressable
          onPress={goToCurrentMonth}
          style={({ pressed }) => [
            styles.todayChip,
            {
              backgroundColor: theme.primarySoft,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Ionicons name="today-outline" size={15} color={theme.primaryDark} />
          <AppText variant="captionBold" style={{ color: theme.primaryDark }}>
            Voltar para este mês
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.two,
    alignItems: 'center',
  },
  pill: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 6,
  },
  arrowBtn: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabel: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.two,
  },
  todayChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
});
