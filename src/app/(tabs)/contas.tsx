import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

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
import type { EntryItem, TransactionKind } from '@/types/finance';
import { sortEntriesForDisplay } from '@/utils/financeRules';
import { formatCurrencyCents } from '@/utils/format';

type FilterTab =
  | 'all'
  | 'unpaid'
  | 'paid'
  | 'income'
  | 'monthly'
  | 'once';

const FILTERS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'Tudo' },
  { id: 'unpaid', label: 'Falta pagar' },
  { id: 'paid', label: 'Pagas' },
  { id: 'income', label: 'Entradas' },
  { id: 'monthly', label: 'Todo mês' },
  { id: 'once', label: 'Só dessa vez' },
];

export default function ContasScreen() {
  const {
    theme,
    cards,
    monthEntries,
    monthSummary,
    togglePaid,
    saveEntryToCalendar,
  } = useFinance();

  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [formVisible, setFormVisible] = useState(false);
  const [formKind, setFormKind] = useState<TransactionKind>('expense');
  const [editingEntry, setEditingEntry] = useState<EntryItem | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<EntryItem | null>(null);
  const [payWithCardEntry, setPayWithCardEntry] = useState<EntryItem | null>(
    null
  );
  const [cardModalVisible, setCardModalVisible] = useState(false);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = monthEntries.filter((item) => {
      // Parcelas geradas ao pagar boleto no cartão ficam só em Cartões
      if (item.sourceBillEntryId) return false;
      if (query && !item.title.toLowerCase().includes(query)) return false;

      switch (filter) {
        case 'unpaid':
          return item.kind === 'expense' && !item.isPaid;
        case 'paid':
          return item.kind === 'expense' && item.isPaid;
        case 'income':
          return item.kind === 'income';
        case 'monthly':
          return item.frequency === 'monthly';
        case 'once':
          return item.frequency === 'once';
        default:
          return true;
      }
    });
    return sortEntriesForDisplay(list);
  }, [monthEntries, filter, search]);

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

  return (
    <ScreenContainer>
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <AppText variant="h1">Contas e Gastos</AppText>
          <AppText variant="caption" tone="secondary">
            Tudo que entra e sai neste mês em um só lugar
          </AppText>
        </View>
      </View>

      <MonthSwitcher />

      {/* Faixa resumo rápida */}
      <View
        style={[
          styles.summaryStrip,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.summaryItem}>
          <AppText variant="label" tone="secondary">
            Entrou
          </AppText>
          <AppText variant="bodyBold" tone="income">
            {formatCurrencyCents(monthSummary.incomeTotalCents)}
          </AppText>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <View style={styles.summaryItem}>
          <AppText variant="label" tone="secondary">
            Já paguei
          </AppText>
          <AppText variant="bodyBold">
            {formatCurrencyCents(monthSummary.expensePaidCents)}
          </AppText>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <View style={styles.summaryItem}>
          <AppText variant="label" tone="secondary">
            Falta pagar
          </AppText>
          <AppText variant="bodyBold" tone="expense">
            {formatCurrencyCents(monthSummary.expensePendingCents)}
          </AppText>
        </View>
      </View>

      {/* Botões de cadastro */}
      <View style={styles.addRow}>
        <AppButton
          label="+ Gasto / Conta"
          compact
          onPress={() => {
            setEditingEntry(null);
            setFormKind('expense');
            setFormVisible(true);
          }}
          style={{ flex: 1 }}
        />
        <AppButton
          label="+ Salário / Entrada"
          variant="secondary"
          compact
          onPress={() => {
            setEditingEntry(null);
            setFormKind('income');
            setFormVisible(true);
          }}
          style={{ flex: 1 }}
        />
      </View>

      {/* Busca simples */}
      <View
        style={[
          styles.searchBox,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Ionicons name="search" size={18} color={theme.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Buscar por nome (ex: luz, aluguel, salário)"
          placeholderTextColor={theme.textMuted}
          style={[styles.searchInput, { color: theme.text }]}
        />
        {search ? (
          <Pressable onPress={() => setSearch('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={theme.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {/* Filtros grandes */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filtersRow}
      >
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setFilter(f.id)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? theme.primary : theme.surface,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <AppText
                variant="captionBold"
                style={{ color: active ? theme.onPrimary : theme.text }}
              >
                {f.label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Lista de itens */}
      {filtered.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons name="document-text-outline" size={34} color={theme.textMuted} />
          <AppText variant="bodyBold" style={{ textAlign: 'center' }}>
            {monthEntries.length === 0
              ? 'Ainda não há nada anotado neste mês'
              : 'Nenhuma conta encontrada nesse filtro'}
          </AppText>
          <AppText
            variant="caption"
            tone="secondary"
            style={{ textAlign: 'center' }}
          >
            {monthEntries.length === 0
              ? 'Toque em "+ Gasto / Conta" ou "+ Salário / Entrada" acima para começar.'
              : 'Tente tocar em "Tudo" para ver todas as anotações do mês.'}
          </AppText>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.map((entry) => (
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
      )}

      <EntryFormModal
        visible={formVisible}
        initialKind={formKind}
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  divider: {
    width: 1,
    height: 30,
  },
  addRow: {
    flexDirection: 'row',
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
  },
  filtersRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  emptyBox: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.four,
    alignItems: 'center',
    gap: 8,
  },
});
