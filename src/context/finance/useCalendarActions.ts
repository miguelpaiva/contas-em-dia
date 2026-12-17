import { useCallback } from 'react';

import {
  openGoogleCalendarLink,
  saveBillDueToDeviceCalendar,
  shareIcsEvents,
  type CalendarEventInput,
} from '@/services/calendarIntegration';
import type { CardStatementStatus, EntryItem, MonthKey } from '@/types/finance';
import { buildSafeDueDate } from '@/utils/dates';
import { formatMonthYearLabel } from '@/utils/format';

import { triggerSuccessHaptic } from './haptics';
import type { FinanceStore } from './store';

export function useCalendarActions(store: FinanceStore) {
  const {
    repo,
    data,
    setData,
    settings,
    currentMonth,
    monthEntries,
    cardSummaries,
  } = store;

  const saveEntryToCalendar = useCallback(
    async (entry: EntryItem): Promise<string> => {
      const res = await saveBillDueToDeviceCalendar({
        event: {
          id: entry.id,
          title: entry.title,
          dueDate: entry.dueDate,
          amountCents: entry.amountCents,
          notes: entry.notes,
          notifyHour: settings.notifyHour,
          notifyMinute: settings.notifyMinute,
          isMonthly: entry.frequency === 'monthly',
        },
        existingEventId: entry.calendarEventId,
        preferredCalendarId: settings.preferredCalendarId,
      });

      const updated: EntryItem = { ...entry, calendarEventId: res.eventId };
      await repo.upsertEntry(updated);
      setData((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => (e.id === entry.id ? updated : e)),
      }));
      triggerSuccessHaptic();
      return res.calendarTitle;
    },
    [
      repo,
      setData,
      settings.notifyHour,
      settings.notifyMinute,
      settings.preferredCalendarId,
    ]
  );

  const openEntryInGoogleCalendar = useCallback(
    async (entry: EntryItem) => {
      await openGoogleCalendarLink({
        id: entry.id,
        title: entry.title,
        dueDate: entry.dueDate,
        amountCents: entry.amountCents,
        notes: entry.notes,
        notifyHour: settings.notifyHour,
        notifyMinute: settings.notifyMinute,
        isMonthly: entry.frequency === 'monthly',
      });
    },
    [settings.notifyHour, settings.notifyMinute]
  );

  const exportMonthToIcs = useCallback(async (): Promise<number> => {
    const events: CalendarEventInput[] = [];

    for (const entry of monthEntries) {
      if (entry.kind === 'expense' && !entry.isPaid && !entry.cardId) {
        events.push({
          id: entry.id,
          title: entry.title,
          dueDate: entry.dueDate,
          amountCents: entry.amountCents,
          notes: entry.notes,
          notifyHour: settings.notifyHour,
          notifyMinute: settings.notifyMinute,
          isMonthly: entry.frequency === 'monthly',
        });
      }
    }

    for (const s of cardSummaries) {
      if (s.unpaidCents > 0 && !s.isPaid) {
        events.push({
          id: `fatura_${s.card.id}_${s.month}`,
          title: `Fatura ${s.card.name}`,
          dueDate: s.dueDate,
          amountCents: s.unpaidCents,
          notes: `${s.items.length} compra(s) no cartão ${s.card.name}`,
          notifyHour: settings.notifyHour,
          notifyMinute: settings.notifyMinute,
          isMonthly: false,
        });
      }
    }

    if (events.length === 0) {
      return 0;
    }

    await shareIcsEvents(events, `contas-em-dia-${currentMonth}.ics`);
    return events.length;
  }, [
    cardSummaries,
    currentMonth,
    monthEntries,
    settings.notifyHour,
    settings.notifyMinute,
  ]);

  const saveCardStatementToCalendar = useCallback(
    async (cardId: string, month: MonthKey): Promise<string> => {
      const summary = cardSummaries.find((s) => s.card.id === cardId && s.month === month);
      const card = data.cards.find((c) => c.id === cardId);
      if (!card) throw new Error('Cartão não encontrado.');

      const dueDate = summary?.dueDate ?? buildSafeDueDate(month, card.dueDay);
      const amountCents = summary?.unpaidCents ?? summary?.totalCents ?? 0;
      const existing = data.cardStatements.find(
        (s) => s.cardId === cardId && s.month === month
      );

      const res = await saveBillDueToDeviceCalendar({
        event: {
          id: `fatura_${cardId}_${month}`,
          title: `Fatura ${card.name}`,
          dueDate,
          amountCents,
          notes: `Vencimento da fatura do cartão ${card.name} (${formatMonthYearLabel(month)})`,
          notifyHour: settings.notifyHour,
          notifyMinute: settings.notifyMinute,
          isMonthly: false,
        },
        existingEventId: existing?.calendarEventId,
        preferredCalendarId: settings.preferredCalendarId,
      });

      const nextStatus: CardStatementStatus = {
        cardId,
        month,
        dueDate,
        paidAt: existing?.paidAt ?? null,
        calendarEventId: res.eventId,
      };
      await repo.upsertCardStatement(nextStatus);

      setData((prev) => {
        const idx = prev.cardStatements.findIndex(
          (s) => s.cardId === cardId && s.month === month
        );
        const list = [...prev.cardStatements];
        if (idx >= 0) list[idx] = nextStatus;
        else list.push(nextStatus);
        return { ...prev, cardStatements: list };
      });

      triggerSuccessHaptic();
      return res.calendarTitle;
    },
    [
      cardSummaries,
      data.cardStatements,
      data.cards,
      repo,
      setData,
      settings.notifyHour,
      settings.notifyMinute,
      settings.preferredCalendarId,
    ]
  );

  const openCardStatementInGoogleCalendar = useCallback(
    async (cardId: string, month: MonthKey) => {
      const summary = cardSummaries.find((s) => s.card.id === cardId && s.month === month);
      const card = data.cards.find((c) => c.id === cardId);
      if (!card) return;

      await openGoogleCalendarLink({
        id: `fatura_${cardId}_${month}`,
        title: `Fatura ${card.name}`,
        dueDate: summary?.dueDate ?? buildSafeDueDate(month, card.dueDay),
        amountCents: summary?.unpaidCents ?? summary?.totalCents ?? 0,
        notes: `Vencimento do cartão ${card.name}`,
        notifyHour: settings.notifyHour,
        notifyMinute: settings.notifyMinute,
        isMonthly: false,
      });
    },
    [cardSummaries, data.cards, settings.notifyHour, settings.notifyMinute]
  );

  return {
    saveEntryToCalendar,
    openEntryInGoogleCalendar,
    exportMonthToIcs,
    saveCardStatementToCalendar,
    openCardStatementInGoogleCalendar,
  };
}