import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { appAlert } from '@/components/ui/appDialog';

import { CardFormModal } from '@/components/CardFormModal';
import { EntryDetailsModal } from '@/components/EntryDetailsModal';
import { EntryFormModal } from '@/components/EntryFormModal';
import { PayWithCardModal } from '@/components/PayWithCardModal';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { EntryCard } from '@/components/ui/EntryCard';
import { MonthSwitcher } from '@/components/ui/MonthSwitcher';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import type { EntryItem, ExpenseType, TransactionKind } from '@/types/finance';
import { formatCurrencyCents, getFriendlyGreeting } from '@/utils/format';
import { suggestMonthlySavingsCents } from '@/utils/savingsRules';

export default function HomeScreen() {
  const router = useRouter();
  const {
    theme,
    settings,
    cards,
    monthEntries,
    monthSummary,
    cardSummaries,
    savingsGoals,
    totalDataCount,
    togglePaid,
    saveEntryToCalendar,
    loadSampleData,
    enableNotificationsWithPrompt,
  } = useFinance();

  const [formVisible, setFormVisible] = useState(false);
  const [formKind, setFormKind] = useState<TransactionKind>('expense');
  const [formExpenseType, setFormExpenseType] = useState<ExpenseType>('bill');
  const [editingEntry, setEditingEntry] = useState<EntryItem | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<EntryItem | null>(null);
  const [payWithCardEntry, setPayWithCardEntry] = useState<EntryItem | null>(
    null
  );
  const [cardModalVisible, setCardModalVisible] = useState(false);

  const openNewForm = (kind: TransactionKind, expType: ExpenseType = 'bill') => {
    setEditingEntry(null);
    setFormKind(kind);
    setFormExpenseType(expType);
    setFormVisible(true);
  };

  const handleQuickCalendar = async (entry: EntryItem) => {
    try {
      const calTitle = await saveEntryToCalendar(entry);
      appAlert(
        'Lembrete salvo!',
        `Colocamos "${entry.title}" na agenda "${calTitle}".`
      );
    } catch (err) {
      appAlert(
        'Agenda do celular',
        err instanceof Error ? err.message : 'Não foi possível salvar na agenda.'
      );
    }
  };

  const balancePositive = monthSummary.balanceProjectedCents >= 0;
  const activeSavingsGoal = savingsGoals.find((goal) => !goal.archived) ?? null;
  const suggestedSavingsCents = suggestMonthlySavingsCents(
    monthSummary.incomeTotalCents,
    monthSummary.balanceProjectedCents
  );
  const totalCardUnpaidCents = cardSummaries.reduce(
    (acc, s) => acc + s.unpaidCents,
    0
  );

  return (
    <ScreenContainer>
      {/* Cabeçalho acolhedor */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <AppText variant="captionBold" tone="primary">
            CONTAS EM DIA
          </AppText>
          <AppText variant="h1">
            {getFriendlyGreeting(new Date().getHours(), settings.userName)}
          </AppText>
        </View>
        <Pressable
          onPress={() => router.push('/ajustes')}
          style={({ pressed }) => [
            styles.bellBtn,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
          accessibilityLabel="Configurar lembretes"
        >
          <Ionicons
            name={
              settings.notificationsEnabled
                ? 'notifications'
                : 'notifications-off-outline'
            }
            size={21}
            color={settings.notificationsEnabled ? theme.primary : theme.textMuted}
          />
        </Pressable>
      </View>

      <MonthSwitcher />

      {/* Cartão Principal: Resumo Fácil do Mês */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.heroTop}>
          <AppText variant="captionBold" tone="secondary">
            Quanto sobra no mês (previsão)
          </AppText>
          <View
            style={[
              styles.healthPill,
              {
                backgroundColor: balancePositive
                  ? theme.successSoft
                  : theme.dangerSoft,
              },
            ]}
          >
            <AppText
              variant="label"
              style={{
                color: balancePositive ? theme.success : theme.danger,
              }}
            >
              {monthEntries.length === 0
                ? 'Mês limpo'
                : balancePositive
                ? 'No azul ✓'
                : 'Atenção no mês'}
            </AppText>
          </View>
        </View>

        <AppText
          variant="hero"
          style={{
            color: balancePositive ? theme.primaryDark : theme.danger,
          }}
        >
          {formatCurrencyCents(monthSummary.balanceProjectedCents)}
        </AppText>

        {/* Barra de comprometimento */}
        <View style={styles.progressSection}>
          <View
            style={[styles.progressTrack, { backgroundColor: theme.surfaceSubtle }]}
          >
            <View
              style={[
                styles.progressFill,
                {
                  width: `${monthSummary.committedPercent}%`,
                  backgroundColor:
                    monthSummary.committedPercent >= 95
                      ? theme.danger
                      : monthSummary.committedPercent >= 75
                      ? theme.warning
                      : theme.primary,
                },
              ]}
            />
          </View>
          <AppText variant="caption" tone="secondary">
            {monthSummary.incomeTotalCents > 0
              ? `Seus gastos usam ${monthSummary.committedPercent}% do que entra no mês`
              : 'Cadastre seu salário ou entradas para ver o quanto sobra'}
          </AppText>
        </View>

        {/* Dois blocos claros: Entrou vs Falta pagar / Pago */}
        <View style={styles.splitRow}>
          <View
            style={[
              styles.miniBox,
              { backgroundColor: theme.incomeSoft, borderColor: 'transparent' },
            ]}
          >
            <AppText variant="captionBold" tone="income">
              Dinheiro que entra
            </AppText>
            <AppText variant="h3" tone="income">
              {formatCurrencyCents(monthSummary.incomeTotalCents)}
            </AppText>
            <AppText variant="caption" tone="secondary">
              Já caiu: {formatCurrencyCents(monthSummary.incomeReceivedCents)}
            </AppText>
          </View>

          <View
            style={[
              styles.miniBox,
              { backgroundColor: theme.expenseSoft, borderColor: 'transparent' },
            ]}
          >
            <AppText variant="captionBold" tone="expense">
              Total de gastos
            </AppText>
            <AppText variant="h3" tone="expense">
              {formatCurrencyCents(monthSummary.expenseTotalCents)}
            </AppText>
            <AppText variant="caption" tone="secondary">
              Falta pagar: {formatCurrencyCents(monthSummary.expensePendingCents)}
            </AppText>
          </View>
        </View>
      </View>

      {activeSavingsGoal && suggestedSavingsCents > 0 ? (
        <Pressable
          onPress={() => router.push('/guardar')}
          style={({ pressed }) => [
            styles.bannerCard,
            {
              backgroundColor: theme.primarySoft,
              borderColor: theme.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Abrir o cofrinho"
        >
          <View style={[styles.bannerIcon, { backgroundColor: theme.surface }]}>
            <Ionicons name="wallet" size={22} color={theme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyBold">
              Este mês dá para separar {formatCurrencyCents(suggestedSavingsCents)}
            </AppText>
            <AppText variant="caption" tone="secondary">
              Meta {activeSavingsGoal.title}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.primary} />
        </Pressable>
      ) : null}

      {/* Botões de ação rápida bem claros */}
      <View style={styles.quickGrid}>
        <AppButton
          label="Anotar Gasto / Conta"
          icon="add-circle"
          onPress={() => openNewForm('expense', 'bill')}
          style={{ flex: 1 }}
        />
        <AppButton
          label="Anotar Salário / Entrada"
          icon="wallet"
          variant="secondary"
          onPress={() => openNewForm('income')}
          style={{ flex: 1 }}
        />
      </View>

      {/* Atalhos rápidos por tipo */}
      <View style={styles.shortcutsRow}>
        {[
          {
            label: 'Aluguel',
            icon: 'home-outline' as const,
            onPress: () => openNewForm('expense', 'rent'),
          },
          {
            label: 'Luz / Água',
            icon: 'flash-outline' as const,
            onPress: () => openNewForm('expense', 'bill'),
          },
          {
            label: 'No Cartão',
            icon: 'card-outline' as const,
            onPress: () => openNewForm('expense', 'card'),
          },
          {
            label: 'Só dessa vez',
            icon: 'bag-handle-outline' as const,
            onPress: () => openNewForm('expense', 'single'),
          },
        ].map((item) => (
          <Pressable
            key={item.label}
            onPress={item.onPress}
            style={({ pressed }) => [
              styles.shortcutTile,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Ionicons name={item.icon} size={20} color={theme.primary} />
            <AppText variant="captionBold" numberOfLines={1}>
              {item.label}
            </AppText>
          </Pressable>
        ))}
      </View>

      {/* Card de boas-vindas se o app ainda estiver vazio */}
      {totalDataCount === 0 ? (
        <View
          style={[
            styles.welcomeCard,
            { backgroundColor: theme.surface, borderColor: theme.primary },
          ]}
        >
          <AppText variant="h2">Bem-vindo ao Contas em Dia!</AppText>
          <AppText variant="body" tone="secondary">
            Aqui você anota tudo sem complicação: seu salário, contas da casa,
            aluguel, cartão de crédito e listas de compras. Nós te lembramos antes
            de vencer!
          </AppText>
          <View style={{ gap: 10, marginTop: 4 }}>
            <AppButton
              label="Colocar meu salário primeiro"
              icon="cash-outline"
              onPress={() => openNewForm('income')}
            />
            <AppButton
              label="Ver exemplo pronto para testar o app"
              icon="sparkles-outline"
              variant="secondary"
              onPress={async () => {
                await loadSampleData();
                await enableNotificationsWithPrompt().catch(() => undefined);
              }}
            />
          </View>
        </View>
      ) : null}

      {/* Seção: Contas para não esquecer (Atrasadas / Vence hoje / Próximos 7 dias) */}
      {monthSummary.urgentEntries.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <AppText variant="h2">Para resolver logo</AppText>
            <Pressable onPress={() => router.push('/contas')}>
              <AppText variant="captionBold" tone="primary">
                Ver tudo
              </AppText>
            </Pressable>
          </View>
          <View style={{ gap: 10 }}>
            {monthSummary.urgentEntries.slice(0, 5).map((entry) => (
              <EntryCard
                key={entry.id}
                entry={entry}
                card={
                  entry.cardId
                    ? cards.find((c) => c.id === entry.cardId)
                    : undefined
                }
                onPress={() => setSelectedEntry(entry)}
                onTogglePaid={() => togglePaid(entry)}
                onQuickCalendar={
                  !entry.cardId ? () => handleQuickCalendar(entry) : undefined
                }
                onPayWithCard={setPayWithCardEntry}
              />
            ))}
          </View>
        </View>
      ) : monthEntries.length > 0 ? (
        <View
          style={[
            styles.allGoodBox,
            { backgroundColor: theme.successSoft, borderColor: theme.success },
          ]}
        >
          <Ionicons name="checkmark-circle" size={26} color={theme.success} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyBold" tone="success">
              Nenhuma conta vencendo nos próximos dias!
            </AppText>
            <AppText variant="caption" tone="secondary">
              Você está com tudo tranquilo por aqui.
            </AppText>
          </View>
        </View>
      ) : null}

      {/* Resumo rápido dos cartões e listas */}
      {(cards.length > 0 || totalCardUnpaidCents > 0) ? (
        <Pressable
          onPress={() => router.push('/cartoes')}
          style={[
            styles.bannerCard,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}
        >
          <View
            style={[
              styles.bannerIcon,
              { backgroundColor: theme.cardAccentSoft },
            ]}
          >
            <Ionicons name="card" size={22} color={theme.cardAccent} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyBold">Faturas de Cartão do Mês</AppText>
            <AppText variant="caption" tone="secondary">
              {totalCardUnpaidCents > 0
                ? `Ainda falta pagar ${formatCurrencyCents(totalCardUnpaidCents)} nos cartões`
                : 'Todas as faturas deste mês estão em dia ✓'}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.textMuted} />
        </Pressable>
      ) : null}

      <Pressable
        onPress={() => router.push('/listas')}
        style={[
          styles.bannerCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={[styles.bannerIcon, { backgroundColor: theme.primarySoft }]}>
          <Ionicons name="checkbox" size={22} color={theme.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyBold">Minhas Listas de Gastos</AppText>
          <AppText variant="caption" tone="secondary">
            Monte listas de mercado, farmácia ou casa e some tudo fácil
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.textMuted} />
      </Pressable>

      <EntryFormModal
        visible={formVisible}
        initialKind={formKind}
        initialExpenseType={formExpenseType}
        editingEntry={editingEntry}
        onClose={() => setFormVisible(false)}
        onRequestNewCard={() => setCardModalVisible(true)}
      />

      <EntryDetailsModal
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
        onEdit={(item) => {
          setEditingEntry(item);
          setFormVisible(true);
        }}
        onPayWithCard={setPayWithCardEntry}
      />

      <PayWithCardModal
        entry={payWithCardEntry}
        onClose={() => setPayWithCardEntry(null)}
        onRequestNewCard={() => setCardModalVisible(true)}
      />

      <CardFormModal
        visible={cardModalVisible}
        onClose={() => setCardModalVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  bellBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  healthPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  progressSection: {
    gap: 6,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  splitRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  miniBox: {
    flex: 1,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: 12,
    gap: 2,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  shortcutsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shortcutTile: {
    flex: 1,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 6,
  },
  welcomeCard: {
    borderRadius: Radius.xl,
    borderWidth: 1.5,
    padding: 18,
    gap: 10,
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  allGoodBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  bannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  bannerIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
