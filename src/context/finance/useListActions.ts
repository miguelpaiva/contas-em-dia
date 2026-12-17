import { useCallback } from 'react';

import { createId } from '@/storage/id';
import type { EntryItem, ExpenseList, ExpenseListItem } from '@/types/finance';
import { buildSafeDueDate } from '@/utils/dates';

import { triggerLightHaptic, triggerSuccessHaptic } from './haptics';
import type { FinanceStore } from './store';

export function useListActions({
  repo,
  data,
  setData,
  currentMonth,
}: FinanceStore) {
  const createExpenseList = useCallback(
    async (input: {
      title: string;
      description?: string;
      icon: string;
      color: string;
    }) => {
      const list: ExpenseList = {
        id: createId('list'),
        title: input.title.trim(),
        description: input.description?.trim() || null,
        icon: input.icon,
        color: input.color,
        linkedEntryId: null,
        createdAt: new Date().toISOString(),
      };
      await repo.upsertExpenseList(list);
      setData((prev) => ({
        ...prev,
        expenseLists: [list, ...prev.expenseLists],
      }));
      triggerSuccessHaptic();
      return list;
    },
    [repo, setData]
  );

  const deleteExpenseList = useCallback(
    async (listId: string) => {
      await repo.deleteExpenseList(listId);
      setData((prev) => ({
        ...prev,
        expenseLists: prev.expenseLists.filter((l) => l.id !== listId),
        expenseListItems: prev.expenseListItems.filter((i) => i.listId !== listId),
      }));
      triggerLightHaptic();
    },
    [repo, setData]
  );

  const addOrUpdateListItem = useCallback(
    async (input: {
      id?: string;
      listId: string;
      title: string;
      amountCents: number;
      quantity?: number;
      checked?: boolean;
    }) => {
      const existing = input.id
        ? data.expenseListItems.find((i) => i.id === input.id)
        : undefined;
      const item: ExpenseListItem = {
        id: existing?.id ?? createId('li'),
        listId: input.listId,
        title: input.title.trim(),
        amountCents: input.amountCents,
        quantity: Math.max(1, input.quantity ?? existing?.quantity ?? 1),
        checked: input.checked ?? existing?.checked ?? false,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };
      await repo.upsertExpenseListItem(item);
      setData((prev) => {
        const idx = prev.expenseListItems.findIndex((i) => i.id === item.id);
        const nextItems = [...prev.expenseListItems];
        if (idx >= 0) nextItems[idx] = item;
        else nextItems.push(item);
        return { ...prev, expenseListItems: nextItems };
      });
      triggerLightHaptic();
    },
    [data.expenseListItems, repo, setData]
  );

  const toggleListItem = useCallback(
    async (item: ExpenseListItem) => {
      const updated: ExpenseListItem = { ...item, checked: !item.checked };
      await repo.upsertExpenseListItem(updated);
      setData((prev) => ({
        ...prev,
        expenseListItems: prev.expenseListItems.map((i) =>
          i.id === item.id ? updated : i
        ),
      }));
      triggerLightHaptic();
    },
    [repo, setData]
  );

  const deleteListItem = useCallback(
    async (itemId: string) => {
      await repo.deleteExpenseListItem(itemId);
      setData((prev) => ({
        ...prev,
        expenseListItems: prev.expenseListItems.filter((i) => i.id !== itemId),
      }));
    },
    [repo, setData]
  );

  const launchListIntoMonthExpenses = useCallback(
    async (listId: string, onlyChecked: boolean): Promise<EntryItem> => {
      const list = data.expenseLists.find((l) => l.id === listId);
      if (!list) throw new Error('Lista não encontrada.');

      const items = data.expenseListItems.filter((i) => i.listId === listId);
      const selected = onlyChecked ? items.filter((i) => i.checked) : items;
      const totalCents = selected.reduce(
        (acc, i) => acc + i.amountCents * Math.max(1, i.quantity),
        0
      );

      if (totalCents <= 0) {
        throw new Error('Coloque o valor de pelo menos um item antes de lançar no mês.');
      }

      const today = new Date();
      const dueDate = buildSafeDueDate(currentMonth, today.getDate());
      const nowIso = today.toISOString();

      const entry: EntryItem = {
        id: createId('ent'),
        month: currentMonth,
        kind: 'expense',
        title: `Lista: ${list.title}`,
        amountCents: totalCents,
        category: list.icon === 'cart' ? 'mercado' : list.icon === 'medkit' ? 'saude' : 'outros',
        expenseType: 'single',
        frequency: 'once',
        dueDate,
        isPaid: true,
        paidAt: nowIso,
        notes: `${selected.length} item(ns) da lista "${list.title}"`,
        createdAt: nowIso,
      };

      const updatedList: ExpenseList = { ...list, linkedEntryId: entry.id };
      await repo.upsertEntry(entry);
      await repo.upsertExpenseList(updatedList);

      setData((prev) => ({
        ...prev,
        entries: [...prev.entries, entry],
        expenseLists: prev.expenseLists.map((l) =>
          l.id === list.id ? updatedList : l
        ),
      }));
      triggerSuccessHaptic();
      return entry;
    },
    [currentMonth, data.expenseLists, data.expenseListItems, repo, setData]
  );

  return {
    createExpenseList,
    deleteExpenseList,
    addOrUpdateListItem,
    toggleListItem,
    deleteListItem,
    launchListIntoMonthExpenses,
  };
}