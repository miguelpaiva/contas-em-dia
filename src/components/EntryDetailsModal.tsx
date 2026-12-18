import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { appAlert } from '@/components/ui/appDialog';

import { CATEGORIES } from '@/constants/categories';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import type { EntryItem } from '@/types/finance';
import { getDueStatus } from '@/utils/financeRules';
import {
  formatCurrencyCents,
  formatDateWithYearBr,
} from '@/utils/format';

import { AppButton } from './ui/AppButton';
import { AppText } from './ui/AppText';
import { StatusBadge } from './ui/StatusBadge';

interface EntryDetailsModalProps {
  entry: EntryItem | null;
  onClose: () => void;
  onEdit: (entry: EntryItem) => void;
  onPayWithCard?: (entry: EntryItem) => void;
}

export function EntryDetailsModal({
  entry,
  onClose,
  onEdit,
  onPayWithCard,
}: EntryDetailsModalProps) {
  const {
    theme,
    cards,
    togglePaid,
    deleteEntry,
    saveEntryToCalendar,
    openEntryInGoogleCalendar,
  } = useFinance();

  if (!entry) return null;

  const cat = CATEGORIES[entry.category] ?? CATEGORIES.outros;
  const card = entry.cardId ? cards.find((c) => c.id === entry.cardId) : undefined;
  const paidWithCard = Boolean(entry.paidWithCardId);
  const payCard = paidWithCard
    ? cards.find((c) => c.id === entry.paidWithCardId)
    : undefined;
  const status = getDueStatus(
    entry.dueDate,
    entry.isPaid,
    undefined,
    entry.kind,
    paidWithCard
  );
  const isIncome = entry.kind === 'income';
  const canPayWithCard =
    !isIncome && !entry.isPaid && !entry.cardId && entry.expenseType !== 'card';

  const handleSaveDeviceCalendar = async () => {
    try {
      const calTitle = await saveEntryToCalendar(entry);
      appAlert(
        'Adicionado à agenda!',
        `Lembrete salvo em "${calTitle}" com aviso 1 dia antes e no dia do vencimento.`
      );
    } catch (err) {
      appAlert(
        'Agenda do celular',
        err instanceof Error ? err.message : 'Não foi possível salvar na agenda.'
      );
    }
  };

  const handleOpenGoogleCalendar = async () => {
    try {
      await openEntryInGoogleCalendar(entry);
    } catch {
      appAlert(
        'Google Agenda',
        'Não foi possível abrir o Google Agenda neste dispositivo.'
      );
    }
  };

  const handleDelete = () => {
    if (entry.recurringId) {
      appAlert(
        'Como quer apagar essa conta mensal?',
        'Escolha se quer tirar só deste mês ou parar de repetir para sempre:',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Só este mês',
            onPress: async () => {
              await deleteEntry(entry, 'single');
              onClose();
            },
          },
          {
            text: 'Este e os próximos meses',
            style: 'destructive',
            onPress: async () => {
              await deleteEntry(entry, 'stop_future');
              onClose();
            },
          },
        ]
      );
      return;
    }

    if (entry.installmentGroupId) {
      appAlert(
        'Compra parcelada',
        'Quer apagar apenas esta parcela ou todas as parcelas desta compra?',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Só esta parcela',
            onPress: async () => {
              await deleteEntry(entry, 'single');
              onClose();
            },
          },
          {
            text: 'Todas as parcelas',
            style: 'destructive',
            onPress: async () => {
              await deleteEntry(entry, 'installment_group');
              onClose();
            },
          },
        ]
      );
      return;
    }

    appAlert(
      'Apagar anotação?',
      `Tem certeza que quer apagar "${entry.title}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            await deleteEntry(entry, 'single');
            onClose();
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={Boolean(entry)}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.background, borderColor: theme.border },
          ]}
        >
          <View style={styles.handle} />
          <ScrollView contentContainerStyle={styles.sheetContent}>
            <View style={styles.topHeader}>
              <View
                style={[
                  styles.bigIcon,
                  {
                    backgroundColor: theme.isDark
                      ? theme.surfaceSubtle
                      : cat.tintBg,
                  },
                ]}
              >
                <Ionicons
                  name={cat.icon as keyof typeof Ionicons.glyphMap}
                  size={28}
                  color={cat.color}
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <AppText variant="h2">{entry.title}</AppText>
                <AppText variant="caption" tone="secondary">
                  {cat.label}
                  {card ? ` • Cartão ${card.name}` : ''}
                </AppText>
              </View>
              <Pressable onPress={onClose} hitSlop={8}>
                <Ionicons name="close" size={24} color={theme.text} />
              </Pressable>
            </View>

            <View
              style={[
                styles.amountCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <AppText variant="caption" tone="secondary">
                {isIncome ? 'Valor da entrada' : 'Valor da conta / gasto'}
              </AppText>
              <AppText
                variant="hero"
                style={{ color: isIncome ? theme.income : theme.text }}
              >
                {formatCurrencyCents(entry.amountCents)}
              </AppText>
              <View style={styles.metaLine}>
                <StatusBadge status={status} />
                <AppText variant="caption" tone="secondary">
                  {isIncome ? 'Previsto para ' : 'Vencimento: '}
                  {formatDateWithYearBr(entry.dueDate)}
                </AppText>
              </View>
              {entry.frequency === 'monthly' ? (
                <AppText variant="captionBold" tone="primary">
                  Repete todo mês automaticamente
                </AppText>
              ) : null}
              {entry.installmentTotal && entry.installmentTotal > 1 ? (
                <AppText variant="captionBold" style={{ color: theme.cardAccent }}>
                  Parcela {entry.installmentNumber} de {entry.installmentTotal}
                </AppText>
              ) : null}
              {payCard ? (
                <AppText variant="captionBold" style={{ color: theme.cardAccent }}>
                  Pago no cartão {payCard.name}
                  {entry.paidWithCardInstallments &&
                  entry.paidWithCardInstallments > 1
                    ? ` em ${entry.paidWithCardInstallments}x`
                    : ' à vista'}
                </AppText>
              ) : null}
              {entry.notes ? (
                <AppText variant="body" tone="secondary" style={{ marginTop: 4 }}>
                  Anotação: {entry.notes}
                </AppText>
              ) : null}
            </View>

            <View style={styles.actions}>
              <AppButton
                label={
                  entry.isPaid
                    ? isIncome
                      ? 'Marcar que ainda não caiu'
                      : paidWithCard
                      ? 'Desfazer pagamento no cartão'
                      : 'Desmarcar pagamento'
                    : isIncome
                    ? 'Confirmar que já caiu na conta'
                    : 'Marcar como Paga ✓'
                }
                icon={entry.isPaid ? 'refresh' : 'checkmark-circle'}
                variant={entry.isPaid ? 'secondary' : 'primary'}
                onPress={async () => {
                  await togglePaid(entry);
                  onClose();
                }}
              />

              {canPayWithCard && onPayWithCard ? (
                <AppButton
                  label="Paguei no cartão de crédito"
                  icon="card-outline"
                  variant="outline"
                  onPress={() => {
                    onClose();
                    onPayWithCard(entry);
                  }}
                />
              ) : null}

              {!isIncome && !entry.cardId ? (
                <View style={styles.calendarRow}>
                  <AppButton
                    label={
                      entry.calendarEventId
                        ? 'Atualizar na Agenda'
                        : 'Salvar na Agenda'
                    }
                    icon="calendar"
                    variant="outline"
                    style={{ flex: 1 }}
                    onPress={handleSaveDeviceCalendar}
                  />
                  <AppButton
                    label="Google Agenda"
                    icon="logo-google"
                    variant="outline"
                    style={{ flex: 1 }}
                    onPress={handleOpenGoogleCalendar}
                  />
                </View>
              ) : null}

              <View style={styles.calendarRow}>
                <AppButton
                  label="Editar"
                  icon="create-outline"
                  variant="secondary"
                  style={{ flex: 1 }}
                  onPress={() => {
                    onClose();
                    onEdit(entry);
                  }}
                />
                <AppButton
                  label="Apagar"
                  icon="trash-outline"
                  variant="danger"
                  style={{ flex: 1 }}
                  onPress={handleDelete}
                />
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  backdropTap: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderTopWidth: 1,
    maxHeight: '85%',
  },
  handle: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(128,128,128,0.35)',
    alignSelf: 'center',
    marginTop: 10,
  },
  sheetContent: {
    padding: Spacing.three,
    gap: 16,
    paddingBottom: 32,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bigIcon: {
    width: 52,
    height: 52,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  actions: {
    gap: 10,
  },
  calendarRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
