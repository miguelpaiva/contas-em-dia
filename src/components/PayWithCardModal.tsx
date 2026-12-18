import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { appAlert } from '@/components/ui/appDialog';

import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import type { EntryItem } from '@/types/finance';
import {
  buildSafeDueDate,
  computeCardStatementMonth,
  getTodayDateKey,
} from '@/utils/dates';
import { splitInstallments } from '@/utils/financeRules';
import {
  formatCurrencyCents,
  formatDateWithYearBr,
  formatMonthYearLabel,
} from '@/utils/format';

import { AppButton } from './ui/AppButton';
import { AppText } from './ui/AppText';

interface PayWithCardModalProps {
  entry: EntryItem | null;
  onClose: () => void;
  onRequestNewCard?: () => void;
}

const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 6, 10, 12];

export function PayWithCardModal({
  entry,
  onClose,
  onRequestNewCard,
}: PayWithCardModalProps) {
  const { theme, cards, payEntryWithCard } = useFinance();
  const [cardId, setCardId] = useState<string | null>(null);
  const [installments, setInstallments] = useState(1);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!entry) return;
    setCardId(cards[0]?.id ?? null);
    setInstallments(1);
    setSaving(false);
  }, [entry, cards]);

  const selectedCard = cards.find((c) => c.id === cardId) ?? null;

  const preview = useMemo(() => {
    if (!entry || !selectedCard) return null;
    const statementMonth = computeCardStatementMonth(
      getTodayDateKey(),
      selectedCard.closingDay,
      selectedCard.dueDay
    );
    const firstDue = buildSafeDueDate(statementMonth, selectedCard.dueDay);
    if (installments <= 1) {
      return `À vista na fatura de ${formatMonthYearLabel(statementMonth)} (vence ${formatDateWithYearBr(firstDue)})`;
    }
    const parts = splitInstallments(entry.amountCents, installments);
    return `${installments}x de ${formatCurrencyCents(parts[0])} • 1ª parcela em ${formatDateWithYearBr(firstDue)}`;
  }, [entry, selectedCard, installments]);

  if (!entry) return null;

  const handleConfirm = async () => {
    if (!cardId) {
      appAlert(
        'Escolha um cartão',
        'Cadastre ou selecione o cartão que você usou para pagar.'
      );
      return;
    }

    setSaving(true);
    try {
      await payEntryWithCard(entry, cardId, installments);
      onClose();
      appAlert(
        'Pago no cartão ✓',
        `"${entry.title}" foi marcada como paga e o valor foi para a fatura do cartão, sem contar duas vezes no mês.`
      );
    } catch (err) {
      appAlert(
        'Não foi possível pagar no cartão',
        err instanceof Error ? err.message : 'Tente de novo em instantes.'
      );
    } finally {
      setSaving(false);
    }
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
          <ScrollView contentContainerStyle={styles.content}>
            <AppText variant="h2">Paguei no cartão</AppText>
            <AppText variant="body" tone="secondary">
              {entry.title} • {formatCurrencyCents(entry.amountCents)}
            </AppText>
            <AppText variant="caption" tone="secondary">
              A conta original fica como paga e o valor vai para a fatura (à
              vista ou parcelado), sem somar dobrado no resumo.
            </AppText>

            {cards.length === 0 ? (
              <View style={{ gap: 10, marginTop: 8 }}>
                <AppText variant="caption" tone="secondary">
                  Você ainda não cadastrou nenhum cartão.
                </AppText>
                {onRequestNewCard ? (
                  <AppButton
                    label="Cadastrar cartão"
                    icon="card-outline"
                    onPress={() => {
                      onClose();
                      onRequestNewCard();
                    }}
                  />
                ) : null}
              </View>
            ) : (
              <>
                <AppText variant="bodyBold" style={{ marginTop: 4 }}>
                  Qual cartão?
                </AppText>
                <View style={styles.chipsRow}>
                  {cards.map((c) => {
                    const active = c.id === cardId;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => setCardId(c.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? c.color : theme.surface,
                            borderColor: active ? c.color : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="captionBold"
                          style={{ color: active ? '#FFFFFF' : theme.text }}
                        >
                          {c.name}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                <AppText variant="bodyBold" style={{ marginTop: 8 }}>
                  À vista ou parcelado?
                </AppText>
                <View style={styles.chipsRow}>
                  {INSTALLMENT_OPTIONS.map((n) => {
                    const active = installments === n;
                    return (
                      <Pressable
                        key={n}
                        onPress={() => setInstallments(n)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? theme.cardAccent
                              : theme.surface,
                            borderColor: active
                              ? theme.cardAccent
                              : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="captionBold"
                          style={{ color: active ? '#FFFFFF' : theme.text }}
                        >
                          {n === 1 ? 'À vista' : `${n}x`}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                {preview ? (
                  <AppText
                    variant="captionBold"
                    style={{ color: theme.cardAccent, marginTop: 4 }}
                  >
                    {preview}
                  </AppText>
                ) : null}
              </>
            )}

            <View style={styles.actions}>
              <AppButton
                label="Cancelar"
                variant="secondary"
                onPress={onClose}
                disabled={saving}
              />
              {cards.length > 0 ? (
                <AppButton
                  label="Confirmar pagamento no cartão"
                  icon="card"
                  onPress={handleConfirm}
                  loading={saving}
                />
              ) : null}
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
  content: {
    padding: Spacing.three,
    gap: 12,
    paddingBottom: 32,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actions: {
    gap: 10,
    marginTop: 8,
  },
});
