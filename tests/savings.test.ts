/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';

import type { EntryItem, SavingsDeposit } from '@/types/finance';
import {
  buildCoachUserContent,
  buildLocalSavingsMessage,
  monthsToReachGoal,
  openRouterErrorMessage,
  parseOpenRouterMessage,
  parseSelicPayload,
  projectSavingsYield,
  savedCentsForGoal,
  suggestMonthlySavingsCents,
  topExpenseCategories,
} from '@/utils/savingsRules';

test('sugere 10% das entradas sem passar da sobra do mês', () => {
  assert.equal(suggestMonthlySavingsCents(300000, 80000), 30000);
  assert.equal(suggestMonthlySavingsCents(300000, 15000), 15000);
  assert.equal(suggestMonthlySavingsCents(300000, 0), 0);
  assert.equal(suggestMonthlySavingsCents(0, 50000), 0);
  assert.equal(suggestMonthlySavingsCents(250000, -100), 0);
});

test('projeção de 12 meses com taxa fixa fica acima do valor parado', () => {
  const stopped = projectSavingsYield({
    alreadySavedCents: 20000,
    monthlyDepositCents: 10000,
    annualRatePercent: 0,
    months: 12,
  });
  assert.equal(stopped.stillCents, 140000);
  assert.equal(stopped.withRateCents, 140000);
  assert.equal(stopped.gainCents, 0);

  const growing = projectSavingsYield({
    alreadySavedCents: 0,
    monthlyDepositCents: 10000,
    annualRatePercent: 12,
    months: 12,
  });
  assert.equal(growing.months, 12);
  assert.equal(growing.stillCents, 120000);
  assert.equal(growing.withRateCents, 126465);
  assert.equal(growing.gainCents, 6465);
});

test('ritmo da meta e soma dos depósitos', () => {
  assert.equal(monthsToReachGoal(0, 1000), 0);
  assert.equal(monthsToReachGoal(25000, 0), null);
  assert.equal(monthsToReachGoal(25000, 10000), 3);

  const deposits: SavingsDeposit[] = [
    {
      id: 'a',
      goalId: 'g1',
      amountCents: 1000,
      date: '2026-12-01',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'b',
      goalId: 'g2',
      amountCents: 9000,
      date: '2026-12-02',
      createdAt: '2026-12-02T00:00:00.000Z',
    },
    {
      id: 'c',
      goalId: 'g1',
      amountCents: 2500,
      date: '2026-12-03',
      createdAt: '2026-12-03T00:00:00.000Z',
    },
  ];
  assert.equal(savedCentsForGoal(deposits, 'g1'), 3500);
});

test('frase local usa a sobra e o nome da meta', () => {
  const tight = buildLocalSavingsMessage({
    incomeCents: 200000,
    balanceProjectedCents: -500,
    suggestedCents: 0,
    goalTitle: 'Reserva',
    savedCents: 0,
    targetCents: 100000,
  });
  assert.match(tight, /não sobra/);

  const message = buildLocalSavingsMessage({
    incomeCents: 300000,
    balanceProjectedCents: 80000,
    suggestedCents: 30000,
    goalTitle: 'Reserva',
    savedCents: 15000,
    targetCents: 100000,
  });
  assert.match(message, /R\$ 300,00/);
  assert.match(message, /Reserva/);
  assert.match(message, /faltam 3 meses/);
});

test('texto para a OpenRouter leva só totais, sem título de conta', () => {
  const entry = {
    id: 'e1',
    month: '2026-12',
    kind: 'expense',
    title: 'Conta secreta da farmácia',
    amountCents: 4000,
    category: 'saude',
    frequency: 'once',
    dueDate: '2026-12-10',
    isPaid: false,
    createdAt: '2026-12-01T00:00:00.000Z',
  } as EntryItem;

  const categories = topExpenseCategories([
    entry,
    {
      ...entry,
      id: 'e2',
      title: 'Luz',
      category: 'contas',
      amountCents: 9000,
      paidWithCardId: 'card-1',
    },
  ]);
  assert.equal(categories.length, 1);
  assert.equal(categories[0]?.label, 'Saúde e Remédios');

  const content = buildCoachUserContent({
    incomeCents: 300000,
    balanceProjectedCents: 80000,
    suggestedCents: 30000,
    goalTitle: 'Reserva',
    savedCents: 15000,
    targetCents: 100000,
    topCategories: categories,
    selicAnnualPercent: 15,
  });
  assert.equal(content.includes('Conta secreta'), false);
  assert.equal(content.includes('farmácia'), false);
  assert.match(content, /Saúde e Remédios/);
  assert.match(content, /15,00%/);
});

test('leitura da série Selic e da resposta da OpenRouter', () => {
  assert.deepEqual(parseSelicPayload([{ data: '11/12/2026', valor: '15.00' }]), {
    annualPercent: 15,
    referenceDate: '11/12/2026',
  });
  assert.equal(parseSelicPayload([]), null);
  assert.equal(parseSelicPayload([{ data: '11/12/2026', valor: 'abc' }]), null);

  assert.equal(
    parseOpenRouterMessage({ choices: [{ message: { content: '  Separe um pouco.  ' } }] }),
    'Separe um pouco.'
  );
  assert.equal(parseOpenRouterMessage({ choices: [] }), null);
  assert.match(openRouterErrorMessage(401), /chave/);
  assert.match(openRouterErrorMessage(404), /modelo/);
});
