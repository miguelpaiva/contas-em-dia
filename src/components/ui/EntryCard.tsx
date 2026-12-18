import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { appAlert } from '@/components/ui/appDialog';

import { CATEGORIES } from '@/constants/categories';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import type { CreditCard, EntryItem } from '@/types/finance';
import { getDueStatus } from '@/utils/financeRules';
import { formatCurrencyCents, formatShortDateBr } from '@/utils/format';

import { AppText } from './AppText';
import { StatusBadge } from './StatusBadge';

interface EntryCardProps {
  entry: EntryItem;
  card?: CreditCard;
  onPress: () => void;
  onTogglePaid: () => void;
  onQuickCalendar?: () => void;
  onPayWithCard?: (entry: EntryItem) => void;
}

export function EntryCard({
  entry,
  card,
  onPress,
  onTogglePaid,
  onQuickCalendar,
  onPayWithCard,
}: EntryCardProps) {
  const { theme, cards } = useFinance();
  const cat = CATEGORIES[entry.category] ?? CATEGORIES.outros;
  const paidWithCard = Boolean(entry.paidWithCardId);
  const status = getDueStatus(
    entry.dueDate,
    entry.isPaid,
    undefined,
    entry.kind,
    paidWithCard
  );
  const payCard =
    paidWithCard && entry.paidWithCardId
      ? cards.find((c) => c.id === entry.paidWithCardId)
      : undefined;

  const isIncome = entry.kind === 'income';
  const amountColor = isIncome
    ? theme.income
    : entry.isPaid
    ? theme.textSecondary
    : status.code === 'overdue'
    ? theme.danger
    : theme.text;

  const canPayWithCard =
    !isIncome &&
    !entry.isPaid &&
    !entry.cardId &&
    entry.expenseType !== 'card' &&
    Boolean(onPayWithCard);

  const metaParts: string[] = [];
  if (entry.frequency === 'monthly') {
    metaParts.push('Todo mês');
  } else if (entry.installmentTotal && entry.installmentTotal > 1) {
    metaParts.push(`Parcela ${entry.installmentNumber}/${entry.installmentTotal}`);
  } else {
    metaParts.push('Só dessa vez');
  }

  if (payCard) {
    metaParts.push(`Pago no ${payCard.name}`);
  } else if (card) {
    metaParts.push(`Cartão ${card.name}`);
  } else {
    metaParts.push(
      isIncome
        ? `Dia ${formatShortDateBr(entry.dueDate)}`
        : `Vence ${formatShortDateBr(entry.dueDate)}`
    );
  }

  const handlePayPress = () => {
    if (!canPayWithCard || cards.length === 0 || !onPayWithCard) {
      onTogglePaid();
      return;
    }

    appAlert('Como você pagou?', entry.title, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Dinheiro / Pix / Débito',
        icon: 'cash-outline',
        onPress: onTogglePaid,
      },
      {
        text: 'No cartão de crédito',
        icon: 'card-outline',
        onPress: () => onPayWithCard(entry),
      },
    ]);
  };

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor:
            status.code === 'overdue' && !isIncome
              ? theme.danger
              : status.code === 'due_today' && !isIncome
              ? theme.warning
              : theme.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View
          style={[
            styles.iconCircle,
            {
              backgroundColor: theme.isDark
                ? theme.surfaceSubtle
                : cat.tintBg,
            },
          ]}
        >
          <Ionicons
            name={cat.icon as keyof typeof Ionicons.glyphMap}
            size={22}
            color={cat.color}
          />
        </View>

        <View style={styles.titleCol}>
          <AppText
            variant="bodyBold"
            style={
              entry.isPaid && !isIncome
                ? {
                    textDecorationLine: 'line-through',
                    color: theme.textSecondary,
                  }
                : undefined
            }
            numberOfLines={2}
          >
            {entry.title}
          </AppText>
          <AppText variant="caption" tone="secondary" numberOfLines={1}>
            {metaParts.join(' • ')}
          </AppText>
        </View>

        <View style={styles.amountCol}>
          <AppText variant="h3" style={{ color: amountColor }}>
            {isIncome ? '+ ' : ''}
            {formatCurrencyCents(entry.amountCents)}
          </AppText>
          {entry.calendarEventId ? (
            <View style={styles.calFlag}>
              <Ionicons name="calendar" size={12} color={theme.primary} />
              <AppText variant="label" tone="primary">
                Na agenda
              </AppText>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.bottomRow}>
        <StatusBadge status={status} />

        <View style={styles.actionsRow}>
          {onQuickCalendar && !entry.isPaid && !isIncome && !entry.cardId ? (
            <Pressable
              onPress={onQuickCalendar}
              hitSlop={6}
              style={({ pressed }) => [
                styles.smallBtn,
                {
                  backgroundColor: theme.surfaceSubtle,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={16}
                color={theme.textSecondary}
              />
              <AppText variant="captionBold" tone="secondary">
                Agenda
              </AppText>
            </Pressable>
          ) : null}

          <Pressable
            onPress={handlePayPress}
            hitSlop={6}
            style={({ pressed }) => [
              styles.payBtn,
              {
                backgroundColor: entry.isPaid
                  ? theme.successSoft
                  : isIncome
                  ? theme.incomeSoft
                  : theme.primary,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons
              name={entry.isPaid ? 'checkmark-done' : 'checkmark'}
              size={16}
              color={
                entry.isPaid
                  ? theme.success
                  : isIncome
                  ? theme.income
                  : theme.onPrimary
              }
            />
            <AppText
              variant="captionBold"
              style={{
                color: entry.isPaid
                  ? theme.success
                  : isIncome
                  ? theme.income
                  : theme.onPrimary,
              }}
            >
              {entry.isPaid
                ? isIncome
                  ? 'Recebido'
                  : paidWithCard
                  ? 'No cartão'
                  : 'Pago'
                : isIncome
                ? 'Já caiu'
                : 'Pagar'}
            </AppText>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  amountCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  calFlag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 'auto',
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    minHeight: 36,
  },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    minHeight: 36,
  },
});
