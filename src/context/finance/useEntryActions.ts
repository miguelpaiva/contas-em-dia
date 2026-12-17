import { useCallback } from 'react';

import { saveBillDueToDeviceCalendar } from '@/services/calendarIntegration';
import { createId } from '@/storage/id';
import type { CategoryId, EntryItem, MonthKey, RecurringTemplate } from '@/types/finance';
import {
  computeCardStatementMonth,
  getTodayDateKey,
  parseDateKey,
  shiftMonthKey,
} from '@/utils/dates';
import {
  applyBillPaidWithCard,
  buildInstallmentEntries,
  buildRecurringEntryForMonth,
  clearBillCardPayment,
} from '@/utils/financeRules';

import { triggerLightHaptic, triggerSuccessHaptic } from './haptics';
import type { FinanceStore } from './store';
import type { CreateEntryInput, DeleteEntryMode } from './types';

export function useEntryActions({ repo, data, setData, settings }: FinanceStore) {
  const createEntry = useCallback(
    async (input: CreateEntryInput) => {
      const nowIso = new Date().toISOString();
      const dueDateObj = parseDateKey(input.dueDate);
      const entryMonth: MonthKey = input.dueDate.slice(0, 7) as MonthKey;
      const dueDay = dueDateObj.getDate();

      if (input.kind === 'expense' && input.expenseType === 'card' && input.cardId) {
        const card = data.cards.find((c) => c.id === input.cardId);
        if (card) {
          const firstStatementMonth = computeCardStatementMonth(
            input.dueDate,
            card.closingDay,
            card.dueDay
          );
          const count = Math.max(1, input.installments ?? 1);
          const created = buildInstallmentEntries({
            idPrefix: createId('cardexp'),
            firstStatementMonth,
            title: input.title.trim(),
            totalAmountCents: input.amountCents,
            installmentCount: count,
            card,
            category: input.category,
            notes: input.notes?.trim(),
            alreadyPaidFirstOnly: input.isPaid,
            createdAt: nowIso,
          });

          await repo.upsertEntries(created);
          setData((prev) => ({
            ...prev,
            entries: [...prev.entries, ...created],
          }));
          triggerSuccessHaptic();
          return { createdEntries: created };
        }
      }

      const payWithCard =
        input.kind === 'expense' &&
        input.isPaid &&
        Boolean(input.paidWithCardId) &&
        input.expenseType !== 'card';
      const payCard = payWithCard
        ? data.cards.find((c) => c.id === input.paidWithCardId)
        : undefined;

      if (input.isMonthly) {
        const templateId = createId('tpl');
        const template: RecurringTemplate = {
          id: templateId,
          kind: input.kind,
          title: input.title.trim(),
          amountCents: input.amountCents,
          category: input.category,
          incomeType: input.incomeType ?? null,
          expenseType: input.expenseType ?? null,
          dueDay,
          cardId: input.cardId ?? null,
          notes: input.notes?.trim() || null,
          startMonth: entryMonth,
          active: true,
          createdAt: nowIso,
        };

        let entry: EntryItem = {
          ...buildRecurringEntryForMonth(template, entryMonth, nowIso),
          isPaid: input.isPaid,
          paidAt: input.isPaid ? nowIso : null,
        };

        let cardEntries: EntryItem[] = [];
        if (payCard) {
          const applied = applyBillPaidWithCard({
            bill: entry,
            card: payCard,
            installments: input.paidWithCardInstallments ?? 1,
            purchaseDate: getTodayDateKey(),
            createdAt: nowIso,
            idPrefix: createId('billcard'),
          });
          entry = applied.bill;
          cardEntries = applied.cardEntries;
        }

        let calendarMessage: string | undefined;
        if (input.addToCalendar && input.kind === 'expense' && !input.isPaid) {
          try {
            const res = await saveBillDueToDeviceCalendar({
              event: {
                id: entry.id,
                title: entry.title,
                dueDate: entry.dueDate,
                amountCents: entry.amountCents,
                notes: entry.notes,
                notifyHour: settings.notifyHour,
                notifyMinute: settings.notifyMinute,
                isMonthly: true,
              },
              preferredCalendarId: settings.preferredCalendarId,
            });
            entry.calendarEventId = res.eventId;
            calendarMessage = `Salvo na agenda "${res.calendarTitle}"`;
          } catch (err) {
            calendarMessage = err instanceof Error ? err.message : 'Não foi possível salvar na agenda.';
          }
        }

        await repo.upsertRecurringTemplate(template);
        await repo.upsertEntry(entry);
        if (cardEntries.length > 0) {
          await repo.upsertEntries(cardEntries);
        }

        setData((prev) => ({
          ...prev,
          recurringTemplates: [...prev.recurringTemplates, template],
          entries: [...prev.entries, entry, ...cardEntries],
        }));

        triggerSuccessHaptic();
        return { createdEntries: [entry, ...cardEntries], calendarMessage };
      }

      let singleEntry: EntryItem = {
        id: createId('ent'),
        month: entryMonth,
        kind: input.kind,
        title: input.title.trim(),
        amountCents: input.amountCents,
        category: input.category,
        incomeType: input.incomeType ?? null,
        expenseType: input.expenseType ?? null,
        frequency: 'once',
        dueDate: input.dueDate,
        isPaid: input.isPaid,
        paidAt: input.isPaid ? nowIso : null,
        cardId: null,
        notes: input.notes?.trim() || null,
        createdAt: nowIso,
      };

      let cardEntries: EntryItem[] = [];
      if (payCard) {
        const applied = applyBillPaidWithCard({
          bill: singleEntry,
          card: payCard,
          installments: input.paidWithCardInstallments ?? 1,
          purchaseDate: getTodayDateKey(),
          createdAt: nowIso,
          idPrefix: createId('billcard'),
        });
        singleEntry = applied.bill;
        cardEntries = applied.cardEntries;
      }

      let calendarMessage: string | undefined;
      if (input.addToCalendar && input.kind === 'expense' && !input.isPaid) {
        try {
          const res = await saveBillDueToDeviceCalendar({
            event: {
              id: singleEntry.id,
              title: singleEntry.title,
              dueDate: singleEntry.dueDate,
              amountCents: singleEntry.amountCents,
              notes: singleEntry.notes,
              notifyHour: settings.notifyHour,
              notifyMinute: settings.notifyMinute,
              isMonthly: false,
            },
            preferredCalendarId: settings.preferredCalendarId,
          });
          singleEntry.calendarEventId = res.eventId;
          calendarMessage = `Salvo na agenda "${res.calendarTitle}"`;
        } catch (err) {
          calendarMessage = err instanceof Error ? err.message : 'Não foi possível salvar na agenda.';
        }
      }

      await repo.upsertEntry(singleEntry);
      if (cardEntries.length > 0) {
        await repo.upsertEntries(cardEntries);
      }
      setData((prev) => ({
        ...prev,
        entries: [...prev.entries, singleEntry, ...cardEntries],
      }));

      triggerSuccessHaptic();
      return { createdEntries: [singleEntry, ...cardEntries], calendarMessage };
    },
    [data.cards, repo, setData, settings.notifyHour, settings.notifyMinute, settings.preferredCalendarId]
  );

  const updateEntry = useCallback(
    async (
      existing: EntryItem,
      patch: {
        title: string;
        amountCents: number;
        category: CategoryId;
        dueDate: string;
        isPaid: boolean;
        notes?: string;
        updateFutureRecurring?: boolean;
      }
    ) => {
      const nextMonth = patch.dueDate.slice(0, 7) as MonthKey;
      const updated: EntryItem = {
        ...existing,
        title: patch.title.trim(),
        amountCents: patch.amountCents,
        category: patch.category,
        dueDate: patch.dueDate,
        month: nextMonth,
        isPaid: patch.isPaid,
        paidAt: patch.isPaid ? existing.paidAt || new Date().toISOString() : null,
        notes: patch.notes?.trim() || null,
      };

      await repo.upsertEntry(updated);

      let nextTemplates = data.recurringTemplates;
      if (patch.updateFutureRecurring && existing.recurringId) {
        const tpl = data.recurringTemplates.find((t) => t.id === existing.recurringId);
        if (tpl) {
          const updatedTpl: RecurringTemplate = {
            ...tpl,
            title: updated.title,
            amountCents: updated.amountCents,
            category: updated.category,
            dueDay: parseDateKey(updated.dueDate).getDate(),
            notes: updated.notes ?? null,
          };
          await repo.upsertRecurringTemplate(updatedTpl);
          nextTemplates = data.recurringTemplates.map((t) =>
            t.id === updatedTpl.id ? updatedTpl : t
          );
        }
      }

      setData((prev) => ({
        ...prev,
        recurringTemplates: nextTemplates,
        entries: prev.entries.map((e) => (e.id === updated.id ? updated : e)),
      }));
      triggerLightHaptic();
    },
    [data.recurringTemplates, repo, setData]
  );

  const togglePaid = useCallback(
    async (entry: EntryItem) => {
      const nextPaid = !entry.isPaid;

      if (!nextPaid && entry.paidWithCardId) {
        const cleared = clearBillCardPayment(entry);
        await repo.deleteEntriesBySourceBillEntryId(entry.id);
        await repo.upsertEntry(cleared);
        setData((prev) => ({
          ...prev,
          entries: prev.entries
            .filter((e) => e.sourceBillEntryId !== entry.id)
            .map((e) => (e.id === entry.id ? cleared : e)),
        }));
        triggerLightHaptic();
        return;
      }

      const updated: EntryItem = {
        ...entry,
        isPaid: nextPaid,
        paidAt: nextPaid ? new Date().toISOString() : null,
        paidWithCardId: nextPaid ? entry.paidWithCardId ?? null : null,
        paidWithCardInstallments: nextPaid
          ? entry.paidWithCardInstallments ?? null
          : null,
      };
      await repo.upsertEntry(updated);
      setData((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => (e.id === entry.id ? updated : e)),
      }));
      if (nextPaid) triggerSuccessHaptic();
      else triggerLightHaptic();
    },
    [repo, setData]
  );

  const payEntryWithCard = useCallback(
    async (
      entry: EntryItem,
      cardId: string,
      installments: number = 1,
      purchaseDate: string = getTodayDateKey()
    ) => {
      if (entry.kind !== 'expense') {
        throw new Error('Só contas e gastos podem ser pagos no cartão.');
      }
      if (entry.cardId || entry.expenseType === 'card') {
        throw new Error('Essa anotação já é uma compra do cartão.');
      }

      const card = data.cards.find((c) => c.id === cardId);
      if (!card) {
        throw new Error('Cartão não encontrado. Cadastre um cartão primeiro.');
      }

      const nowIso = new Date().toISOString();

      await repo.deleteEntriesBySourceBillEntryId(entry.id);

      const { bill, cardEntries } = applyBillPaidWithCard({
        bill: entry,
        card,
        installments,
        purchaseDate,
        createdAt: nowIso,
        idPrefix: createId('billcard'),
      });

      await repo.upsertEntry(bill);
      await repo.upsertEntries(cardEntries);

      setData((prev) => ({
        ...prev,
        entries: [
          ...prev.entries.filter(
            (e) => e.id !== entry.id && e.sourceBillEntryId !== entry.id
          ),
          bill,
          ...cardEntries,
        ],
      }));

      triggerSuccessHaptic();
      return { bill, cardEntries };
    },
    [data.cards, repo, setData]
  );

  const deleteEntry = useCallback(
    async (entry: EntryItem, mode: DeleteEntryMode) => {
      if (mode === 'installment_group' && entry.installmentGroupId) {
        const sourceBillId = entry.sourceBillEntryId;
        await repo.deleteEntriesByInstallmentGroup(entry.installmentGroupId);

        let clearedBill: EntryItem | null = null;
        if (sourceBillId) {
          const bill = data.entries.find((e) => e.id === sourceBillId);
          if (bill?.paidWithCardId) {
            clearedBill = clearBillCardPayment(bill);
            await repo.upsertEntry(clearedBill);
          }
        }

        setData((prev) => ({
          ...prev,
          entries: prev.entries
            .filter((e) => e.installmentGroupId !== entry.installmentGroupId)
            .map((e) =>
              clearedBill && e.id === clearedBill.id ? clearedBill : e
            ),
        }));
        triggerLightHaptic();
        return;
      }

      if (mode === 'stop_future' && entry.recurringId) {
        const tpl = data.recurringTemplates.find((t) => t.id === entry.recurringId);
        if (tpl) {
          const updatedTpl: RecurringTemplate = {
            ...tpl,
            active: false,
            endMonth: shiftMonthKey(entry.month, -1),
          };
          await repo.upsertRecurringTemplate(updatedTpl);
        }
        await repo.deleteEntriesBySourceBillEntryId(entry.id);
        await repo.deleteEntriesByRecurringAfterMonth(
          entry.recurringId,
          entry.month
        );
        setData((prev) => ({
          ...prev,
          recurringTemplates: prev.recurringTemplates.map((t) =>
            t.id === entry.recurringId
              ? { ...t, active: false, endMonth: shiftMonthKey(entry.month, -1) }
              : t
          ),
          entries: prev.entries.filter(
            (e) =>
              e.sourceBillEntryId !== entry.id &&
              !(e.recurringId === entry.recurringId && e.month >= entry.month)
          ),
        }));
        triggerLightHaptic();
        return;
      }

      await repo.deleteEntriesBySourceBillEntryId(entry.id);
      await repo.deleteEntry(entry.id);

      let clearedBill: EntryItem | null = null;
      if (entry.sourceBillEntryId) {
        const remaining = data.entries.filter(
          (e) =>
            e.sourceBillEntryId === entry.sourceBillEntryId && e.id !== entry.id
        );
        if (remaining.length === 0) {
          const bill = data.entries.find((e) => e.id === entry.sourceBillEntryId);
          if (bill?.paidWithCardId) {
            clearedBill = clearBillCardPayment(bill);
            await repo.upsertEntry(clearedBill);
          }
        }
      }

      if (entry.recurringId) {
        const skipped = { recurringId: entry.recurringId, month: entry.month };
        await repo.addSkippedRecurring(skipped);
        setData((prev) => ({
          ...prev,
          entries: prev.entries
            .filter((e) => e.id !== entry.id && e.sourceBillEntryId !== entry.id)
            .map((e) =>
              clearedBill && e.id === clearedBill.id ? clearedBill : e
            ),
          skippedRecurring: [...prev.skippedRecurring, skipped],
        }));
      } else {
        setData((prev) => ({
          ...prev,
          entries: prev.entries
            .filter((e) => e.id !== entry.id && e.sourceBillEntryId !== entry.id)
            .map((e) =>
              clearedBill && e.id === clearedBill.id ? clearedBill : e
            ),
        }));
      }
      triggerLightHaptic();
    },
    [data.entries, data.recurringTemplates, repo, setData]
  );

  return {
    createEntry,
    updateEntry,
    togglePaid,
    payEntryWithCard,
    deleteEntry,
  };
}