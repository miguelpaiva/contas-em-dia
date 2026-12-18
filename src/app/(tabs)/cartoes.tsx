import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { appAlert } from '@/components/ui/appDialog';

import { CardFormModal } from '@/components/CardFormModal';
import { EntryDetailsModal } from '@/components/EntryDetailsModal';
import { EntryFormModal } from '@/components/EntryFormModal';
import { PayWithCardModal } from '@/components/PayWithCardModal';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { MonthSwitcher } from '@/components/ui/MonthSwitcher';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import type { CreditCard, EntryItem } from '@/types/finance';
import { formatCurrencyCents, formatDateWithYearBr } from '@/utils/format';

export default function CartoesScreen() {
  const {
    theme,
    currentMonth,
    cardSummaries,
    payCardStatement,
    saveCardStatementToCalendar,
    openCardStatementInGoogleCalendar,
  } = useFinance();

  const [cardModalVisible, setCardModalVisible] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);

  const [entryFormVisible, setEntryFormVisible] = useState(false);
  const [activeCardIdForEntry, setActiveCardIdForEntry] = useState<
    string | undefined
  >(undefined);
  const [editingEntry, setEditingEntry] = useState<EntryItem | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<EntryItem | null>(null);
  const [payWithCardEntry, setPayWithCardEntry] = useState<EntryItem | null>(
    null
  );

  const handleCalendarCard = async (cardId: string, cardName: string) => {
    try {
      const calTitle = await saveCardStatementToCalendar(cardId, currentMonth);
      appAlert(
        'Vencimento na agenda!',
        `Lembrete da fatura ${cardName} salvo em "${calTitle}".`
      );
    } catch (err) {
      appAlert(
        'Agenda do celular',
        err instanceof Error ? err.message : 'Não foi possível salvar na agenda.'
      );
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <AppText variant="h1">Meus Cartões</AppText>
          <AppText variant="caption" tone="secondary">
            Controle suas faturas e compras parceladas sem dor de cabeça
          </AppText>
        </View>
      </View>

      <MonthSwitcher />

      <AppButton
        label="Cadastrar novo cartão"
        icon="card-outline"
        onPress={() => {
          setEditingCard(null);
          setCardModalVisible(true);
        }}
      />

      {cardSummaries.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons name="card-outline" size={40} color={theme.cardAccent} />
          <AppText variant="h3" style={{ textAlign: 'center' }}>
            Nenhum cartão cadastrado ainda
          </AppText>
          <AppText
            variant="body"
            tone="secondary"
            style={{ textAlign: 'center' }}
          >
            Cadastre seu cartão (ex: Nubank, Caixa, Itaú). Quando você anotar uma
            compra parcelada, o app divide certinho e te lembra do vencimento da
            fatura!
          </AppText>
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          {cardSummaries.map((summary) => {
            const { card } = summary;
            const limitPct =
              card.limitCents && card.limitCents > 0
                ? Math.min(100, Math.round((summary.totalCents / card.limitCents) * 100))
                : null;

            return (
              <View
                key={card.id}
                style={[
                  styles.cardWrapper,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {/* Topo colorido do cartão */}
                <View style={[styles.cardTopBand, { backgroundColor: card.color }]}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="h2" style={{ color: '#FFFFFF' }}>
                      {card.name}
                    </AppText>
                    <AppText
                      variant="caption"
                      style={{ color: 'rgba(255,255,255,0.88)' }}
                    >
                      Fecha dia {card.closingDay} • Vence dia {card.dueDay}
                    </AppText>
                  </View>
                  <Pressable
                    onPress={() => {
                      setEditingCard(card);
                      setCardModalVisible(true);
                    }}
                    style={styles.editCardIcon}
                    hitSlop={8}
                  >
                    <Ionicons name="settings-outline" size={20} color="#FFFFFF" />
                  </Pressable>
                </View>

                <View style={styles.cardBody}>
                  <View style={styles.invoiceRow}>
                    <View>
                      <AppText variant="caption" tone="secondary">
                        Fatura do mês (vence {formatDateWithYearBr(summary.dueDate)})
                      </AppText>
                      <AppText variant="hero">
                        {formatCurrencyCents(summary.totalCents)}
                      </AppText>
                    </View>
                    <StatusBadge status={summary.status} />
                  </View>

                  {limitPct !== null && card.limitCents ? (
                    <View style={{ gap: 4 }}>
                      <View
                        style={[
                          styles.limitTrack,
                          { backgroundColor: theme.surfaceSubtle },
                        ]}
                      >
                        <View
                          style={[
                            styles.limitFill,
                            {
                              width: `${limitPct}%`,
                              backgroundColor:
                                limitPct >= 90 ? theme.danger : card.color,
                            },
                          ]}
                        />
                      </View>
                      <AppText variant="caption" tone="secondary">
                        Usando {limitPct}% do limite de{' '}
                        {formatCurrencyCents(card.limitCents)}
                      </AppText>
                    </View>
                  ) : null}

                  {/* Botões de ação da fatura */}
                  <View style={styles.cardButtonsRow}>
                    <AppButton
                      label="+ Compra"
                      icon="add"
                      compact
                      style={{ flex: 1 }}
                      onPress={() => {
                        setEditingEntry(null);
                        setActiveCardIdForEntry(card.id);
                        setEntryFormVisible(true);
                      }}
                    />

                    {summary.totalCents > 0 ? (
                      <AppButton
                        label={summary.isPaid ? 'Fatura Paga ✓' : 'Pagar Fatura'}
                        icon={summary.isPaid ? 'checkmark-done' : 'checkmark'}
                        variant={summary.isPaid ? 'secondary' : 'primary'}
                        compact
                        style={{ flex: 1 }}
                        onPress={() =>
                          payCardStatement(card.id, currentMonth, !summary.isPaid)
                        }
                      />
                    ) : null}
                  </View>

                  <View style={styles.cardButtonsRow}>
                    <AppButton
                      label="Lembrar na Agenda"
                      icon="calendar-outline"
                      variant="outline"
                      compact
                      style={{ flex: 1 }}
                      onPress={() => handleCalendarCard(card.id, card.name)}
                    />
                    <AppButton
                      label="Google Agenda"
                      icon="logo-google"
                      variant="outline"
                      compact
                      style={{ flex: 1 }}
                      onPress={() =>
                        openCardStatementInGoogleCalendar(card.id, currentMonth)
                      }
                    />
                  </View>

                  {/* Compras dessa fatura */}
                  <View
                    style={[
                      styles.itemsBox,
                      { borderTopColor: theme.border },
                    ]}
                  >
                    <AppText variant="captionBold" tone="secondary">
                      Compras nesta fatura ({summary.items.length})
                    </AppText>

                    {summary.items.length === 0 ? (
                      <AppText variant="caption" tone="muted">
                        Nenhuma compra anotada neste cartão para este mês.
                      </AppText>
                    ) : (
                      summary.items.map((item) => (
                        <Pressable
                          key={item.id}
                          onPress={() => setSelectedEntry(item)}
                          style={({ pressed }) => [
                            styles.purchaseRow,
                            {
                              backgroundColor: theme.surfaceSubtle,
                              opacity: pressed ? 0.8 : 1,
                            },
                          ]}
                        >
                          <View style={{ flex: 1 }}>
                            <AppText
                              variant="bodyBold"
                              style={
                                item.isPaid
                                  ? {
                                      textDecorationLine: 'line-through',
                                      color: theme.textSecondary,
                                    }
                                  : undefined
                              }
                            >
                              {item.title}
                            </AppText>
                            <AppText variant="caption" tone="secondary">
                              {item.installmentTotal && item.installmentTotal > 1
                                ? `Parcela ${item.installmentNumber} de ${item.installmentTotal}`
                                : 'Compra à vista'}
                              {item.isPaid ? ' • Pago ✓' : ''}
                            </AppText>
                          </View>
                          <AppText variant="bodyBold">
                            {formatCurrencyCents(item.amountCents)}
                          </AppText>
                        </Pressable>
                      ))
                    )}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}

      <CardFormModal
        visible={cardModalVisible}
        editingCard={editingCard}
        onClose={() => setCardModalVisible(false)}
      />

      <EntryFormModal
        visible={entryFormVisible}
        initialKind="expense"
        initialExpenseType="card"
        initialCardId={activeCardIdForEntry}
        editingEntry={editingEntry}
        onClose={() => setEntryFormVisible(false)}
        onRequestNewCard={() => setCardModalVisible(true)}
      />

      <EntryDetailsModal
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
        onEdit={(item) => {
          setEditingEntry(item);
          setEntryFormVisible(true);
        }}
        onPayWithCard={setPayWithCardEntry}
      />

      <PayWithCardModal
        entry={payWithCardEntry}
        onClose={() => setPayWithCardEntry(null)}
        onRequestNewCard={() => setCardModalVisible(true)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emptyBox: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.four,
    alignItems: 'center',
    gap: 10,
  },
  cardWrapper: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    overflow: 'hidden',
  },
  cardTopBand: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  editCardIcon: {
    padding: 6,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  cardBody: {
    padding: 16,
    gap: 12,
  },
  invoiceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  limitTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  limitFill: {
    height: '100%',
    borderRadius: 4,
  },
  cardButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  itemsBox: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 8,
  },
  purchaseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
});
