/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildGoogleCalendarUrl,
  buildIcsContent,
} from '@/services/calendarBuilders';
import { buildSampleData } from '@/storage/sampleData';
import type { CreditCard, EntryItem, RecurringTemplate } from '@/types/finance';
import {
  buildSafeDueDate,
  computeCardStatementMonth,
  shiftMonthKey,
} from '@/utils/dates';
import {
  applyBillPaidWithCard,
  buildInstallmentEntries,
  buildRecurringEntryForMonth,
  clearBillCardPayment,
  computeCardStatementSummaries,
  computeMonthSummary,
  getDueStatus,
  shouldMaterializeTemplateForMonth,
  splitInstallments,
} from '@/utils/financeRules';
import {
  formatCurrencyCents,
  formatMonthYearLabel,
  formatShortDateBr,
  parseBrazilianCurrencyToCents,
} from '@/utils/format';

test('formatação e leitura de moeda brasileira (R$)', () => {
  assert.equal(formatCurrencyCents(0), 'R$ 0,00');
  assert.equal(formatCurrencyCents(125000), 'R$ 1.250,00');
  assert.equal(formatCurrencyCents(-4590), '-R$ 45,90');

  assert.equal(parseBrazilianCurrencyToCents('150'), 15000);
  assert.equal(parseBrazilianCurrencyToCents('150,5'), 15050);
  assert.equal(parseBrazilianCurrencyToCents('1.250,90'), 125090);
  assert.equal(parseBrazilianCurrencyToCents('R$ 89,90'), 8990);
  assert.equal(parseBrazilianCurrencyToCents('89.90'), 8990);
  assert.equal(parseBrazilianCurrencyToCents('abc'), null);
});

test('datas, rolagem de mês e proteção para dias 29/30/31', () => {
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');

  assert.equal(buildSafeDueDate('2026-02', 31), '2026-02-28');
  assert.equal(buildSafeDueDate('2024-02', 31), '2024-02-29');
  assert.equal(buildSafeDueDate('2026-04', 31), '2026-04-30');

  assert.equal(formatMonthYearLabel('2026-12'), 'Dezembro de 2026');
  assert.equal(formatShortDateBr('2026-12-05'), '05/12');
});

test('cálculo do mês da fatura do cartão de crédito', () => {
  // Cartão fecha dia 3 e vence dia 10 do mesmo ciclo
  assert.equal(computeCardStatementMonth('2026-12-02', 3, 10), '2026-12');
  assert.equal(computeCardStatementMonth('2026-12-05', 3, 10), '2027-01');

  // Cartão fecha dia 25 e vence dia 5 do mês seguinte
  assert.equal(computeCardStatementMonth('2026-12-10', 25, 5), '2027-01');
  assert.equal(computeCardStatementMonth('2026-12-28', 25, 5), '2027-02');
});

test('divisão exata de parcelas em centavos sem perda', () => {
  const parts = splitInstallments(10000, 3);
  assert.deepEqual(parts, [3334, 3333, 3333]);
  assert.equal(
    parts.reduce((a, b) => a + b, 0),
    10000
  );

  const card: CreditCard = {
    id: 'c1',
    name: 'Nubank',
    color: '#7C3AED',
    closingDay: 3,
    dueDay: 10,
    limitCents: 200000,
    createdAt: '2026-12-01T00:00:00Z',
  };

  const entries = buildInstallmentEntries({
    idPrefix: 'inst1',
    firstStatementMonth: '2026-12',
    title: 'Geladeira',
    totalAmountCents: 10000,
    installmentCount: 3,
    card,
    createdAt: '2026-12-01T00:00:00Z',
  });

  assert.equal(entries.length, 3);
  assert.equal(entries[0].month, '2026-12');
  assert.equal(entries[1].month, '2027-01');
  assert.equal(entries[2].month, '2027-02');
  assert.equal(entries[1].installmentNumber, 2);
  assert.equal(entries[1].installmentTotal, 3);
  assert.equal(entries[2].dueDate, '2027-02-10');
});

test('status de vencimento em linguagem simples e resumo do mês', () => {
  assert.equal(getDueStatus('2026-12-10', true, '2026-12-12').code, 'paid');
  assert.equal(getDueStatus('2026-12-10', false, '2026-12-12').code, 'overdue');
  assert.equal(getDueStatus('2026-12-12', false, '2026-12-12').code, 'due_today');
  assert.equal(getDueStatus('2026-12-14', false, '2026-12-12').code, 'due_soon');
  assert.equal(getDueStatus('2026-12-25', false, '2026-12-12').code, 'upcoming');

  const entries: EntryItem[] = [
    {
      id: 'inc1',
      month: '2026-12',
      kind: 'income',
      title: 'Salário',
      amountCents: 300000,
      category: 'salario',
      frequency: 'monthly',
      dueDate: '2026-12-05',
      isPaid: true,
      createdAt: '2026-12-01',
    },
    {
      id: 'exp1',
      month: '2026-12',
      kind: 'expense',
      title: 'Aluguel',
      amountCents: 120000,
      category: 'casa',
      frequency: 'monthly',
      dueDate: '2026-12-10',
      isPaid: true,
      createdAt: '2026-12-01',
    },
    {
      id: 'exp2',
      month: '2026-12',
      kind: 'expense',
      title: 'Luz',
      amountCents: 20000,
      category: 'contas',
      frequency: 'monthly',
      dueDate: '2026-12-15',
      isPaid: false,
      createdAt: '2026-12-01',
    },
  ];

  const summary = computeMonthSummary(entries, '2026-12-12');
  assert.equal(summary.incomeTotalCents, 300000);
  assert.equal(summary.expenseTotalCents, 140000);
  assert.equal(summary.expensePaidCents, 120000);
  assert.equal(summary.expensePendingCents, 20000);
  assert.equal(summary.balanceProjectedCents, 160000);
  assert.equal(summary.dueSoonCount, 1);
  assert.equal(summary.urgentEntries.length, 1);
});

test('pagar conta no cartão não conta o gasto duas vezes no mês', () => {
  const card: CreditCard = {
    id: 'c1',
    name: 'Nubank',
    color: '#7C3AED',
    closingDay: 3,
    dueDay: 10,
    limitCents: 500000,
    createdAt: '2026-12-01T00:00:00Z',
  };

  const bill: EntryItem = {
    id: 'bill-luz',
    month: '2026-12',
    kind: 'expense',
    title: 'Conta de Luz',
    amountCents: 18000,
    category: 'contas',
    expenseType: 'bill',
    frequency: 'monthly',
    dueDate: '2026-12-15',
    isPaid: false,
    createdAt: '2026-12-01T00:00:00Z',
  };

  assert.equal(
    getDueStatus('2026-12-15', true, '2026-12-12', 'expense', true).label,
    'Pago no cartão ✓'
  );

  const { bill: paidBill, cardEntries } = applyBillPaidWithCard({
    bill,
    card,
    installments: 1,
    purchaseDate: '2026-12-12',
    createdAt: '2026-12-12T12:00:00Z',
    idPrefix: 'pay1',
  });

  assert.equal(paidBill.isPaid, true);
  assert.equal(paidBill.paidWithCardId, 'c1');
  assert.equal(paidBill.paidWithCardInstallments, 1);
  assert.equal(cardEntries.length, 1);
  assert.equal(cardEntries[0].sourceBillEntryId, 'bill-luz');
  assert.equal(cardEntries[0].cardId, 'c1');
  assert.equal(cardEntries[0].amountCents, 18000);

  const summary = computeMonthSummary(
    [paidBill, ...cardEntries],
    '2026-12-12'
  );
  // Só a parcela do cartão entra no total — a conta original é ignorada
  assert.equal(summary.expenseTotalCents, 18000);
  assert.equal(summary.cardTotalsByCardId.c1, 18000);
  assert.equal(summary.overdueCount, 0);
  assert.equal(summary.urgentEntries.length, 0);

  const parcelado = applyBillPaidWithCard({
    bill,
    card,
    installments: 3,
    purchaseDate: '2026-12-12',
    createdAt: '2026-12-12T12:00:00Z',
    idPrefix: 'pay3',
  });
  assert.equal(parcelado.cardEntries.length, 3);
  assert.equal(
    parcelado.cardEntries.reduce((acc, e) => acc + e.amountCents, 0),
    18000
  );

  const cleared = clearBillCardPayment(paidBill);
  assert.equal(cleared.isPaid, false);
  assert.equal(cleared.paidWithCardId, null);
});

test('materialização de contas recorrentes respeita início, fim e exclusões pontuais', () => {
  const tpl: RecurringTemplate = {
    id: 'tpl1',
    kind: 'expense',
    title: 'Internet',
    amountCents: 9990,
    category: 'celular',
    dueDay: 15,
    startMonth: '2026-12',
    endMonth: '2027-02',
    active: true,
    createdAt: '2026-12-01',
  };

  assert.equal(shouldMaterializeTemplateForMonth(tpl, '2026-11', [], []), false);
  assert.equal(shouldMaterializeTemplateForMonth(tpl, '2026-12', [], []), true);
  assert.equal(
    shouldMaterializeTemplateForMonth(tpl, '2027-01', [], [
      { recurringId: 'tpl1', month: '2027-01' },
    ]),
    false
  );
  assert.equal(shouldMaterializeTemplateForMonth(tpl, '2027-03', [], []), false);

  const built = buildRecurringEntryForMonth(tpl, '2027-02');
  assert.equal(built.dueDate, '2027-02-15');
  assert.equal(built.recurringId, 'tpl1');
});

test('resumo de faturas de cartão e links de agenda Google/.ics', () => {
  const sample = buildSampleData(new Date(2026, 11, 12));
  const currentMonth = '2026-12';

  const cardSummaries = computeCardStatementSummaries({
    cards: sample.cards,
    entries: sample.entries,
    month: currentMonth,
    statementStatuses: [],
    todayStr: '2026-12-12',
  });

  assert.equal(cardSummaries.length, 2);
  assert.ok(cardSummaries[0].totalCents > 0);

  const googleUrl = buildGoogleCalendarUrl({
    id: 'e1',
    title: 'Conta de Luz',
    dueDate: '2026-12-15',
    amountCents: 18950,
    notifyHour: 9,
    notifyMinute: 0,
    isMonthly: true,
  });

  assert.ok(googleUrl.startsWith('https://calendar.google.com/calendar/render?'));
  assert.ok(googleUrl.includes('action=TEMPLATE'));
  assert.ok(googleUrl.includes('RRULE%3AFREQ%3DMONTHLY'));

  const ics = buildIcsContent([
    {
      id: 'e1',
      title: 'Aluguel, Casa',
      dueDate: '2026-12-10',
      amountCents: 125000,
      isMonthly: true,
    },
  ]);

  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('SUMMARY:Pagar: Aluguel\\, Casa (R$ 1.250\\,00)'));
  assert.ok(ics.includes('RRULE:FREQ=MONTHLY'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('END:VCALENDAR'));
});
