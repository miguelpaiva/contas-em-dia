import { useCallback } from 'react';

import { createId } from '@/storage/id';
import type { CreditCard, EntryItem, MonthKey } from '@/types/finance';
import { buildSafeDueDate } from '@/utils/dates';
import { clearBillCardPayment } from '@/utils/financeRules';

import { triggerLightHaptic, triggerSuccessHaptic } from './haptics';
import type { FinanceStore } from './store';

export function useCardActions({ repo, data, setData }: FinanceStore) {
  const saveCard = useCallback(
    async (input: Omit<CreditCard, 'id' | 'createdAt'> & { id?: string }) => {
      const existing = input.id ? data.cards.find((c) => c.id === input.id) : undefined;
      const card: CreditCard = {
        id: existing?.id ?? createId('card'),
        name: input.name.trim(),
        color: input.color,
        closingDay: input.closingDay,
        dueDay: input.dueDay,
        limitCents: input.limitCents,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };

      await repo.upsertCard(card);
      setData((prev) => {
        const idx = prev.cards.findIndex((c) => c.id === card.id);
        const nextCards = [...prev.cards];
        if (idx >= 0) nextCards[idx] = card;
        else nextCards.push(card);
        return { ...prev, cards: nextCards };
      });
      triggerSuccessHaptic();
      return card;
    },
    [data.cards, repo, setData]
  );

  const deleteCard = useCallback(
    async (cardId: string) => {
      const relatedEntries = data.entries.filter((e) => e.cardId === cardId);
      const billIdsToClear = new Set(
        relatedEntries
          .map((e) => e.sourceBillEntryId)
          .filter((id): id is string => Boolean(id))
      );
      for (const e of data.entries) {
        if (e.paidWithCardId === cardId) billIdsToClear.add(e.id);
      }

      const clearedBills: EntryItem[] = [];
      for (const billId of billIdsToClear) {
        const bill = data.entries.find((e) => e.id === billId);
        if (bill) {
          const cleared = clearBillCardPayment(bill);
          clearedBills.push(cleared);
          await repo.upsertEntry(cleared);
        }
      }

      for (const e of relatedEntries) {
        await repo.deleteEntry(e.id);
      }
      await repo.deleteCard(cardId);

      const removedIds = new Set(relatedEntries.map((e) => e.id));
      const clearedById = new Map(clearedBills.map((b) => [b.id, b]));

      setData((prev) => ({
        ...prev,
        cards: prev.cards.filter((c) => c.id !== cardId),
        cardStatements: prev.cardStatements.filter((s) => s.cardId !== cardId),
        entries: prev.entries
          .filter((e) => !removedIds.has(e.id))
          .map((e) => clearedById.get(e.id) ?? e),
      }));
      triggerLightHaptic();
    },
    [data.entries, repo, setData]
  );

  const payCardStatement = useCallback(
    async (cardId: string, month: MonthKey, markAsPaid: boolean = true) => {
      const card = data.cards.find((c) => c.id === cardId);
      if (!card) return;
      const nowIso = new Date().toISOString();
      const dueDate = buildSafeDueDate(month, card.dueDay);

      const affectedEntries = data.entries
        .filter((e) => e.cardId === cardId && e.month === month)
        .map((e) => ({
          ...e,
          isPaid: markAsPaid,
          paidAt: markAsPaid ? e.paidAt || nowIso : null,
        }));

      await repo.upsertEntries(affectedEntries);

      const existingStatement = data.cardStatements.find(
        (s) => s.cardId === cardId && s.month === month
      );
      const nextStatement = {
        cardId,
        month,
        dueDate,
        paidAt: markAsPaid ? nowIso : null,
        calendarEventId: existingStatement?.calendarEventId ?? null,
      };
      await repo.upsertCardStatement(nextStatement);

      setData((prev) => {
        const updatedIds = new Map(affectedEntries.map((e) => [e.id, e]));
        const nextEntries = prev.entries.map((e) => updatedIds.get(e.id) ?? e);
        const idx = prev.cardStatements.findIndex(
          (s) => s.cardId === cardId && s.month === month
        );
        const nextStatements = [...prev.cardStatements];
        if (idx >= 0) nextStatements[idx] = nextStatement;
        else nextStatements.push(nextStatement);

        return {
          ...prev,
          entries: nextEntries,
          cardStatements: nextStatements,
        };
      });

      if (markAsPaid) triggerSuccessHaptic();
      else triggerLightHaptic();
    },
    [data.cards, data.entries, data.cardStatements, repo, setData]
  );

  return { saveCard, deleteCard, payCardStatement };
}