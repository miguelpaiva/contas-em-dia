import type {
  CardStatementStatus,
  CreditCard,
  EntryItem,
  MonthKey,
  RecurringTemplate,
  SkippedRecurring,
} from '@/types/finance';

import {
  buildSafeDueDate,
  compareMonthKeys,
  computeCardStatementMonth,
  diffDaysFromToday,
  getTodayDateKey,
  shiftMonthKey,
} from './dates';
import { formatShortDateBr } from './format';

export type DueStatusCode = 'paid' | 'overdue' | 'due_today' | 'due_soon' | 'upcoming';

export interface DueStatusInfo {
  code: DueStatusCode;
  label: string;
  helper: string;
}

export function getDueStatus(
  dueDateStr: string,
  isPaid: boolean,
  todayStr: string = getTodayDateKey(),
  kind: 'expense' | 'income' = 'expense',
  paidWithCard: boolean = false
): DueStatusInfo {
  if (isPaid) {
    if (kind === 'expense' && paidWithCard) {
      return {
        code: 'paid',
        label: 'Pago no cartão ✓',
        helper: 'Valor enviado para a fatura do cartão',
      };
    }
    return {
      code: 'paid',
      label: kind === 'income' ? 'Já entrou ✓' : 'Pago ✓',
      helper: kind === 'income' ? 'Dinheiro confirmado' : 'Conta quitada',
    };
  }

  const diff = diffDaysFromToday(dueDateStr, todayStr);

  if (kind === 'income') {
    if (diff < 0) {
      return {
        code: 'due_today',
        label: 'A confirmar',
        helper: `Previsto para ${formatShortDateBr(dueDateStr)}`,
      };
    }
    if (diff === 0) {
      return {
        code: 'due_today',
        label: 'Cai hoje!',
        helper: 'Previsto para hoje',
      };
    }
    return {
      code: 'upcoming',
      label: `Entra dia ${dueDateStr.slice(8, 10)}`,
      helper: `Previsto para ${formatShortDateBr(dueDateStr)}`,
    };
  }

  if (diff < 0) {
    const daysLate = Math.abs(diff);
    return {
      code: 'overdue',
      label: daysLate === 1 ? 'Atrasada (1 dia)' : `Atrasada (${daysLate} dias)`,
      helper: `Venceu em ${formatShortDateBr(dueDateStr)}`,
    };
  }

  if (diff === 0) {
    return {
      code: 'due_today',
      label: 'Vence hoje!',
      helper: 'Pague hoje para evitar juros',
    };
  }

  if (diff === 1) {
    return {
      code: 'due_soon',
      label: 'Vence amanhã',
      helper: `Dia ${formatShortDateBr(dueDateStr)}`,
    };
  }

  if (diff <= 3) {
    return {
      code: 'due_soon',
      label: `Faltam ${diff} dias`,
      helper: `Vence em ${formatShortDateBr(dueDateStr)}`,
    };
  }

  return {
    code: 'upcoming',
    label: `Vence ${formatShortDateBr(dueDateStr)}`,
    helper: `Em dia • faltam ${diff} dias`,
  };
}

export interface MonthSummary {
  incomeTotalCents: number;
  incomeReceivedCents: number;
  incomePendingCents: number;
  expenseTotalCents: number;
  expensePaidCents: number;
  expensePendingCents: number;
  balanceProjectedCents: number;
  balanceInPocketNowCents: number;
  committedPercent: number;
  overdueCount: number;
  dueTodayCount: number;
  dueSoonCount: number;
  urgentEntries: EntryItem[];
  cardTotalsByCardId: Record<string, number>;
}

export function computeMonthSummary(
  entries: EntryItem[],
  todayStr: string = getTodayDateKey()
): MonthSummary {
  let incomeTotalCents = 0;
  let incomeReceivedCents = 0;
  let incomePendingCents = 0;
  let expenseTotalCents = 0;
  let expensePaidCents = 0;
  let expensePendingCents = 0;
  let overdueCount = 0;
  let dueTodayCount = 0;
  let dueSoonCount = 0;

  const urgentEntries: EntryItem[] = [];
  const cardTotalsByCardId: Record<string, number> = {};

  for (const item of entries) {
    if (item.kind === 'income') {
      incomeTotalCents += item.amountCents;
      if (item.isPaid) {
        incomeReceivedCents += item.amountCents;
      } else {
        incomePendingCents += item.amountCents;
      }
      continue;
    }

    // Contas quitadas com cartão de crédito transferem o custo para a fatura do cartão,
    // evitando somar o mesmo valor duas vezes no resumo.
    if (item.paidWithCardId) {
      continue;
    }

    expenseTotalCents += item.amountCents;
    if (item.isPaid) {
      expensePaidCents += item.amountCents;
    } else {
      expensePendingCents += item.amountCents;
    }

    if (item.cardId) {
      cardTotalsByCardId[item.cardId] = (cardTotalsByCardId[item.cardId] ?? 0) + item.amountCents;
    }

    if (!item.isPaid) {
      const diff = diffDaysFromToday(item.dueDate, todayStr);
      if (diff < 0) {
        overdueCount += 1;
        urgentEntries.push(item);
      } else if (diff === 0) {
        dueTodayCount += 1;
        urgentEntries.push(item);
      } else if (diff <= 7) {
        if (diff <= 3) dueSoonCount += 1;
        urgentEntries.push(item);
      }
    }
  }

  urgentEntries.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const balanceProjectedCents = incomeTotalCents - expenseTotalCents;
  const balanceInPocketNowCents = incomeReceivedCents - expensePaidCents;
  const committedPercent =
    incomeTotalCents > 0
      ? Math.min(100, Math.round((expenseTotalCents / incomeTotalCents) * 100))
      : expenseTotalCents > 0
      ? 100
      : 0;

  return {
    incomeTotalCents,
    incomeReceivedCents,
    incomePendingCents,
    expenseTotalCents,
    expensePaidCents,
    expensePendingCents,
    balanceProjectedCents,
    balanceInPocketNowCents,
    committedPercent,
    overdueCount,
    dueTodayCount,
    dueSoonCount,
    urgentEntries,
    cardTotalsByCardId,
  };
}

/**
 * Divide um valor total em centavos em N parcelas sem perder nenhum centavo por arredondamento.
 */
export function splitInstallments(totalCents: number, installmentCount: number): number[] {
  const safeCount = Math.max(1, Math.floor(installmentCount));
  const safeTotal = Math.max(0, Math.round(totalCents));
  const base = Math.floor(safeTotal / safeCount);
  const remainder = safeTotal % safeCount;
  const result: number[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    result.push(i < remainder ? base + 1 : base);
  }
  return result;
}

export function buildInstallmentEntries(params: {
  idPrefix: string;
  firstStatementMonth: MonthKey;
  title: string;
  totalAmountCents: number;
  installmentCount: number;
  card: CreditCard;
  category?: EntryItem['category'];
  notes?: string;
  alreadyPaidFirstOnly?: boolean;
  sourceBillEntryId?: string | null;
  createdAt: string;
}): EntryItem[] {
  const parts = splitInstallments(params.totalAmountCents, params.installmentCount);
  const groupId = `${params.idPrefix}_grp`;
  const count = parts.length;

  return parts.map((amountCents, index) => {
    const month = shiftMonthKey(params.firstStatementMonth, index);
    const dueDate = buildSafeDueDate(month, params.card.dueDay);
    const installmentNumber = index + 1;

    return {
      id: `${params.idPrefix}_p${installmentNumber}`,
      month,
      kind: 'expense',
      title: params.title,
      amountCents,
      category: params.category ?? 'cartao',
      expenseType: 'card',
      frequency: 'once',
      dueDate,
      isPaid: index === 0 ? Boolean(params.alreadyPaidFirstOnly) : false,
      paidAt: index === 0 && params.alreadyPaidFirstOnly ? params.createdAt : null,
      cardId: params.card.id,
      installmentNumber: count > 1 ? installmentNumber : null,
      installmentTotal: count > 1 ? count : null,
      installmentGroupId: count > 1 ? groupId : null,
      sourceBillEntryId: params.sourceBillEntryId ?? null,
      notes: params.notes ?? null,
      createdAt: params.createdAt,
    };
  });
}

/**
 * Marca uma conta/boleto como paga no cartão e gera as parcelas na fatura.
 * O resumo do mês ignora a conta original (paidWithCardId) e conta só as parcelas.
 */
export function applyBillPaidWithCard(params: {
  bill: EntryItem;
  card: CreditCard;
  installments?: number;
  purchaseDate: string;
  createdAt: string;
  idPrefix: string;
}): { bill: EntryItem; cardEntries: EntryItem[] } {
  const installmentCount = Math.max(1, Math.floor(params.installments ?? 1));
  const firstStatementMonth = computeCardStatementMonth(
    params.purchaseDate,
    params.card.closingDay,
    params.card.dueDay
  );

  const bill: EntryItem = {
    ...params.bill,
    isPaid: true,
    paidAt: params.createdAt,
    paidWithCardId: params.card.id,
    paidWithCardInstallments: installmentCount,
  };

  const cardEntries = buildInstallmentEntries({
    idPrefix: params.idPrefix,
    firstStatementMonth,
    title: bill.title,
    totalAmountCents: bill.amountCents,
    installmentCount,
    card: params.card,
    category: bill.category,
    notes: bill.notes ?? undefined,
    sourceBillEntryId: bill.id,
    createdAt: params.createdAt,
  });

  return { bill, cardEntries };
}

export function clearBillCardPayment(bill: EntryItem): EntryItem {
  return {
    ...bill,
    isPaid: false,
    paidAt: null,
    paidWithCardId: null,
    paidWithCardInstallments: null,
  };
}

export function shouldMaterializeTemplateForMonth(
  template: RecurringTemplate,
  month: MonthKey,
  existingEntries: EntryItem[],
  skipped: SkippedRecurring[]
): boolean {
  if (!template.active) return false;
  if (compareMonthKeys(month, template.startMonth) < 0) return false;
  if (template.endMonth && compareMonthKeys(month, template.endMonth) > 0) return false;

  const isSkipped = skipped.some(
    (s) => s.recurringId === template.id && s.month === month
  );
  if (isSkipped) return false;

  const alreadyExists = existingEntries.some(
    (entry) => entry.recurringId === template.id && entry.month === month
  );
  return !alreadyExists;
}

export function buildRecurringEntryForMonth(
  template: RecurringTemplate,
  month: MonthKey,
  createdAt: string = new Date().toISOString()
): EntryItem {
  return {
    id: `rec_${template.id}_${month}`,
    month,
    kind: template.kind,
    title: template.title,
    amountCents: template.amountCents,
    category: template.category,
    incomeType: template.incomeType ?? null,
    expenseType: template.expenseType ?? null,
    frequency: 'monthly',
    dueDate: buildSafeDueDate(month, template.dueDay),
    isPaid: false,
    paidAt: null,
    cardId: template.cardId ?? null,
    recurringId: template.id,
    notes: template.notes ?? null,
    createdAt,
  };
}

export interface CardStatementSummary {
  card: CreditCard;
  month: MonthKey;
  dueDate: string;
  totalCents: number;
  paidCents: number;
  unpaidCents: number;
  items: EntryItem[];
  isPaid: boolean;
  calendarEventId: string | null;
  status: DueStatusInfo;
}

export function computeCardStatementSummaries(params: {
  cards: CreditCard[];
  entries: EntryItem[];
  month: MonthKey;
  statementStatuses: CardStatementStatus[];
  todayStr?: string;
}): CardStatementSummary[] {
  const todayStr = params.todayStr ?? getTodayDateKey();

  return params.cards.map((card) => {
    const items = params.entries
      .filter((e) => e.kind === 'expense' && e.cardId === card.id && e.month === params.month)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const totalCents = items.reduce((acc, item) => acc + item.amountCents, 0);
    const paidCents = items.reduce((acc, item) => acc + (item.isPaid ? item.amountCents : 0), 0);
    const unpaidCents = totalCents - paidCents;

    const statusRecord = params.statementStatuses.find(
      (s) => s.cardId === card.id && s.month === params.month
    );
    const dueDate = statusRecord?.dueDate ?? buildSafeDueDate(params.month, card.dueDay);

    const allItemsPaid = items.length > 0 && unpaidCents === 0;
    const isPaid = Boolean(statusRecord?.paidAt) || allItemsPaid;

    const status =
      items.length === 0 && !statusRecord?.paidAt
        ? {
            code: 'upcoming' as const,
            label: 'Sem compras no mês',
            helper: `Vencimento dia ${String(card.dueDay).padStart(2, '0')}`,
          }
        : getDueStatus(dueDate, isPaid, todayStr, 'expense');

    return {
      card,
      month: params.month,
      dueDate,
      totalCents,
      paidCents,
      unpaidCents,
      items,
      isPaid,
      calendarEventId: statusRecord?.calendarEventId ?? null,
      status,
    };
  });
}

export function sortEntriesForDisplay(entries: EntryItem[], todayStr: string = getTodayDateKey()): EntryItem[] {
  const rank = (item: EntryItem): number => {
    if (item.kind === 'expense') {
      if (item.isPaid) return 4;
      const diff = diffDaysFromToday(item.dueDate, todayStr);
      if (diff < 0) return 0; // Atrasadas primeiro!
      if (diff === 0) return 1; // Vence hoje!
      return 2; // Próximas a vencer
    }
    return item.isPaid ? 5 : 3;
  };

  return [...entries].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    return a.dueDate.localeCompare(b.dueDate);
  });
}
