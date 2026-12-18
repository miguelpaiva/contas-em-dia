import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { appAlert } from '@/components/ui/appDialog';

import { LIST_PRESETS } from '@/constants/categories';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import type { ExpenseList } from '@/types/finance';
import {
  formatCurrencyCents,
  parseBrazilianCurrencyToCents,
} from '@/utils/format';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';

export default function ListasScreen() {
  const {
    theme,
    expenseLists,
    expenseListItems,
    createExpenseList,
    deleteExpenseList,
    addOrUpdateListItem,
    toggleListItem,
    deleteListItem,
    launchListIntoMonthExpenses,
  } = useFinance();

  const [newListVisible, setNewListVisible] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newIcon, setNewIcon] = useState<string>(LIST_PRESETS[0].icon);
  const [newColor, setNewColor] = useState<string>(LIST_PRESETS[0].color);

  const [openedListId, setOpenedListId] = useState<string | null>(null);
  const [itemTitle, setItemTitle] = useState('');
  const [itemAmountText, setItemAmountText] = useState('');
  const [itemQty, setItemQty] = useState(1);

  const openedList: ExpenseList | null = useMemo(
    () => expenseLists.find((l) => l.id === openedListId) ?? null,
    [expenseLists, openedListId]
  );

  const openedItems = useMemo(
    () =>
      openedList
        ? expenseListItems.filter((i) => i.listId === openedList.id)
        : [],
    [expenseListItems, openedList]
  );

  const openedTotals = useMemo(() => {
    let totalCents = 0;
    let checkedCents = 0;
    let checkedCount = 0;
    for (const item of openedItems) {
      const sub = item.amountCents * Math.max(1, item.quantity);
      totalCents += sub;
      if (item.checked) {
        checkedCents += sub;
        checkedCount += 1;
      }
    }
    return { totalCents, checkedCents, checkedCount };
  }, [openedItems]);

  const handleCreateList = async () => {
    if (!newTitle.trim()) {
      appAlert('Falta o nome', 'Dê um nome fácil para a lista (ex: Mercado).');
      return;
    }
    const created = await createExpenseList({
      title: newTitle.trim(),
      description: newDesc.trim() || undefined,
      icon: newIcon,
      color: newColor,
    });
    setNewListVisible(false);
    setNewTitle('');
    setNewDesc('');
    setOpenedListId(created.id);
  };

  const handleAddItem = async () => {
    if (!openedList) return;
    if (!itemTitle.trim()) {
      appAlert('Falta o nome do item', 'Ex: Arroz, Leite, Remédio...');
      return;
    }
    const cents = itemAmountText.trim()
      ? parseBrazilianCurrencyToCents(itemAmountText) ?? 0
      : 0;
    await addOrUpdateListItem({
      listId: openedList.id,
      title: itemTitle.trim(),
      amountCents: cents,
      quantity: itemQty,
      checked: false,
    });
    setItemTitle('');
    setItemAmountText('');
    setItemQty(1);
  };

  const handleDeleteList = (list: ExpenseList) => {
    appAlert(
      'Apagar lista?',
      `Quer apagar a lista "${list.title}" e todos os itens dela?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            if (openedListId === list.id) setOpenedListId(null);
            await deleteExpenseList(list.id);
          },
        },
      ]
    );
  };

  const handleLaunchExpense = () => {
    if (!openedList) return;
    const hasChecked = openedTotals.checkedCents > 0;

    if (!hasChecked && openedTotals.totalCents <= 0) {
      appAlert(
        'Sem valores ainda',
        'Coloque o preço nos itens para conseguir lançar o total nos gastos do mês.'
      );
      return;
    }

    if (hasChecked && openedTotals.checkedCents < openedTotals.totalCents) {
      appAlert(
        'Qual valor quer lançar no mês?',
        `Você marcou ${formatCurrencyCents(openedTotals.checkedCents)} e a lista inteira soma ${formatCurrencyCents(openedTotals.totalCents)}.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: `Só os marcados (${formatCurrencyCents(openedTotals.checkedCents)})`,
            onPress: async () => {
              const entry = await launchListIntoMonthExpenses(openedList.id, true);
              appAlert(
                'Lançado no mês!',
                `"${entry.title}" (${formatCurrencyCents(entry.amountCents)}) entrou nos seus gastos.`
              );
            },
          },
          {
            text: `Toda a lista (${formatCurrencyCents(openedTotals.totalCents)})`,
            onPress: async () => {
              const entry = await launchListIntoMonthExpenses(openedList.id, false);
              appAlert(
                'Lançado no mês!',
                `"${entry.title}" (${formatCurrencyCents(entry.amountCents)}) entrou nos seus gastos.`
              );
            },
          },
        ]
      );
      return;
    }

    launchListIntoMonthExpenses(openedList.id, false)
      .then((entry) => {
        appAlert(
          'Lançado no mês!',
          `"${entry.title}" (${formatCurrencyCents(entry.amountCents)}) foi adicionado aos seus gastos do mês.`
        );
      })
      .catch((err) => {
        appAlert(
          'Aviso',
          err instanceof Error ? err.message : 'Não foi possível lançar.'
        );
      });
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <AppText variant="h1">Listas de Gastos</AppText>
          <AppText variant="caption" tone="secondary">
            Anote compras do mercado, farmácia ou tarefas e some tudo na hora
          </AppText>
        </View>
      </View>

      <AppButton
        label="Criar nova lista"
        icon="add-circle"
        onPress={() => {
          setNewTitle('');
          setNewDesc('');
          setNewIcon(LIST_PRESETS[0].icon);
          setNewColor(LIST_PRESETS[0].color);
          setNewListVisible(true);
        }}
      />

      {expenseLists.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons name="checkbox-outline" size={38} color={theme.primary} />
          <AppText variant="h3" style={{ textAlign: 'center' }}>
            Crie sua primeira lista de gastos
          </AppText>
          <AppText
            variant="body"
            tone="secondary"
            style={{ textAlign: 'center' }}
          >
            Ideal para feira, mercado do mês, lista de remédios ou compras de
            casa. Quando terminar, você joga o total direto nas suas contas do mês!
          </AppText>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {expenseLists.map((list) => {
            const items = expenseListItems.filter((i) => i.listId === list.id);
            const checkedCount = items.filter((i) => i.checked).length;
            const totalCents = items.reduce(
              (acc, i) => acc + i.amountCents * Math.max(1, i.quantity),
              0
            );
            const checkedCents = items.reduce(
              (acc, i) =>
                acc + (i.checked ? i.amountCents * Math.max(1, i.quantity) : 0),
              0
            );
            const pct =
              items.length > 0
                ? Math.round((checkedCount / items.length) * 100)
                : 0;

            return (
              <Pressable
                key={list.id}
                onPress={() => setOpenedListId(list.id)}
                style={({ pressed }) => [
                  styles.listCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
              >
                <View style={styles.listTop}>
                  <View
                    style={[
                      styles.listIcon,
                      { backgroundColor: list.color + '20' },
                    ]}
                  >
                    <Ionicons
                      name={list.icon as keyof typeof Ionicons.glyphMap}
                      size={22}
                      color={list.color}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="h3">{list.title}</AppText>
                    <AppText variant="caption" tone="secondary">
                      {items.length === 0
                        ? 'Toque para adicionar itens'
                        : `${checkedCount} de ${items.length} marcados • Total ${formatCurrencyCents(totalCents)}`}
                    </AppText>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={20}
                    color={theme.textMuted}
                  />
                </View>

                {items.length > 0 ? (
                  <View style={{ gap: 4 }}>
                    <View
                      style={[
                        styles.progressTrack,
                        { backgroundColor: theme.surfaceSubtle },
                      ]}
                    >
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${pct}%`, backgroundColor: list.color },
                        ]}
                      />
                    </View>
                    {checkedCents > 0 ? (
                      <AppText variant="captionBold" tone="primary">
                        Já marcado: {formatCurrencyCents(checkedCents)}
                      </AppText>
                    ) : null}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Modal: Criar nova lista */}
      <Modal
        visible={newListVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setNewListVisible(false)}
      >
        <KeyboardAvoidingView
          style={[styles.modalRoot, { backgroundColor: theme.background }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.modalHeader,
              { backgroundColor: theme.surface, borderBottomColor: theme.border },
            ]}
          >
            <AppText variant="h2">Nova lista de gastos</AppText>
            <Pressable onPress={() => setNewListVisible(false)} hitSlop={8}>
              <Ionicons name="close" size={24} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody}>
            <AppText variant="bodyBold">Modelos prontos (toque para escolher):</AppText>
            <View style={styles.presetsWrap}>
              {LIST_PRESETS.map((p) => (
                <Pressable
                  key={p.title}
                  onPress={() => {
                    setNewTitle(p.title);
                    setNewIcon(p.icon);
                    setNewColor(p.color);
                  }}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor:
                        newTitle === p.title ? p.color + '20' : theme.surface,
                      borderColor:
                        newTitle === p.title ? p.color : theme.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={p.icon as keyof typeof Ionicons.glyphMap}
                    size={16}
                    color={p.color}
                  />
                  <AppText variant="captionBold">{p.title}</AppText>
                </Pressable>
              ))}
            </View>

            <View style={{ gap: 6 }}>
              <AppText variant="bodyBold">Nome da lista</AppText>
              <TextInput
                value={newTitle}
                onChangeText={setNewTitle}
                placeholder="Ex: Compras do Mercado"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
              />
            </View>

            <View style={{ gap: 6 }}>
              <AppText variant="bodyBold">Descrição curta (opcional)</AppText>
              <TextInput
                value={newDesc}
                onChangeText={setNewDesc}
                placeholder="Ex: Para fazer no sábado"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
              />
            </View>

            <AppButton
              label="Criar lista"
              icon="checkmark-circle"
              onPress={handleCreateList}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal: Dentro da Lista (itens, soma e lançar no mês) */}
      <Modal
        visible={Boolean(openedList)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpenedListId(null)}
      >
        {openedList ? (
          <KeyboardAvoidingView
            style={[styles.modalRoot, { backgroundColor: theme.background }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View
              style={[
                styles.modalHeader,
                {
                  backgroundColor: theme.surface,
                  borderBottomColor: theme.border,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <AppText variant="h2" numberOfLines={1}>
                  {openedList.title}
                </AppText>
                {openedList.description ? (
                  <AppText variant="caption" tone="secondary">
                    {openedList.description}
                  </AppText>
                ) : null}
              </View>
              <Pressable
                onPress={() => handleDeleteList(openedList)}
                style={{ marginRight: 12 }}
                hitSlop={8}
              >
                <Ionicons name="trash-outline" size={22} color={theme.danger} />
              </Pressable>
              <Pressable onPress={() => setOpenedListId(null)} hitSlop={8}>
                <Ionicons name="close" size={24} color={theme.text} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalBody}
              keyboardShouldPersistTaps="handled"
            >
              {/* Totais da lista */}
              <View
                style={[
                  styles.listTotalsCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" tone="secondary">
                    Total da lista
                  </AppText>
                  <AppText variant="h2">
                    {formatCurrencyCents(openedTotals.totalCents)}
                  </AppText>
                </View>
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <AppText variant="caption" tone="secondary">
                    Já marcado ({openedTotals.checkedCount})
                  </AppText>
                  <AppText variant="h2" tone="primary">
                    {formatCurrencyCents(openedTotals.checkedCents)}
                  </AppText>
                </View>
              </View>

              {/* Formulário rápido para adicionar item */}
              <View
                style={[
                  styles.addItemCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <AppText variant="bodyBold">Adicionar item na lista</AppText>
                <TextInput
                  value={itemTitle}
                  onChangeText={setItemTitle}
                  placeholder="Nome (ex: Arroz 5kg, Remédio...)"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.background,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />
                <View style={styles.itemSecondRow}>
                  <TextInput
                    value={itemAmountText}
                    onChangeText={setItemAmountText}
                    keyboardType="decimal-pad"
                    placeholder="Preço R$ (ex: 25,00)"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.input,
                      {
                        flex: 1,
                        backgroundColor: theme.background,
                        borderColor: theme.border,
                        color: theme.text,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.qtyBox,
                      {
                        backgroundColor: theme.background,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Pressable
                      onPress={() => setItemQty((q) => Math.max(1, q - 1))}
                      style={styles.qtyBtn}
                    >
                      <Ionicons name="remove" size={18} color={theme.text} />
                    </Pressable>
                    <AppText variant="bodyBold">{itemQty}x</AppText>
                    <Pressable
                      onPress={() => setItemQty((q) => q + 1)}
                      style={styles.qtyBtn}
                    >
                      <Ionicons name="add" size={18} color={theme.text} />
                    </Pressable>
                  </View>
                </View>
                <AppButton
                  label="Colocar na lista"
                  icon="add"
                  compact
                  onPress={handleAddItem}
                />
              </View>

              {/* Itens */}
              {openedItems.length === 0 ? (
                <AppText
                  variant="body"
                  tone="secondary"
                  style={{ textAlign: 'center', marginTop: 12 }}
                >
                  Nenhum item ainda. Use o campo acima para anotar o que precisa!
                </AppText>
              ) : (
                <View style={{ gap: 8 }}>
                  {openedItems.map((item) => {
                    const subtotal =
                      item.amountCents * Math.max(1, item.quantity);
                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.itemRow,
                          {
                            backgroundColor: theme.surface,
                            borderColor: item.checked
                              ? theme.primary
                              : theme.border,
                          },
                        ]}
                      >
                        <Pressable
                          onPress={() => toggleListItem(item)}
                          style={styles.itemLeft}
                        >
                          <Ionicons
                            name={
                              item.checked ? 'checkbox' : 'square-outline'
                            }
                            size={24}
                            color={
                              item.checked ? theme.primary : theme.textMuted
                            }
                          />
                          <View style={{ flex: 1 }}>
                            <AppText
                              variant="bodyBold"
                              style={
                                item.checked
                                  ? {
                                      textDecorationLine: 'line-through',
                                      color: theme.textSecondary,
                                    }
                                  : undefined
                              }
                            >
                              {item.quantity > 1 ? `${item.quantity}x ` : ''}
                              {item.title}
                            </AppText>
                            {item.amountCents > 0 ? (
                              <AppText variant="caption" tone="secondary">
                                {formatCurrencyCents(subtotal)}
                              </AppText>
                            ) : (
                              <AppText variant="caption" tone="muted">
                                Sem preço informado
                              </AppText>
                            )}
                          </View>
                        </Pressable>

                        <Pressable
                          onPress={() => deleteListItem(item.id)}
                          hitSlop={8}
                          style={{ padding: 6 }}
                        >
                          <Ionicons
                            name="close"
                            size={18}
                            color={theme.textMuted}
                          />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>

            <View
              style={[
                styles.modalFooter,
                { backgroundColor: theme.surface, borderTopColor: theme.border },
              ]}
            >
              <AppButton
                label="Jogar valor nos gastos do mês"
                icon="send"
                onPress={handleLaunchExpense}
              />
            </View>
          </KeyboardAvoidingView>
        ) : null}
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emptyBox: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.four,
    alignItems: 'center',
    gap: 10,
  },
  listCard: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 10,
  },
  listTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  listIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  modalRoot: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalBody: {
    padding: Spacing.three,
    gap: 14,
    paddingBottom: 30,
  },
  presetsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    minHeight: 46,
  },
  listTotalsCard: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: 14,
    alignItems: 'center',
  },
  addItemCard: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 10,
  },
  itemSecondRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
    minHeight: 46,
    paddingHorizontal: 6,
    gap: 8,
  },
  qtyBtn: {
    padding: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: 12,
    gap: 8,
  },
  itemLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalFooter: {
    padding: Spacing.three,
    borderTopWidth: 1,
  },
});
