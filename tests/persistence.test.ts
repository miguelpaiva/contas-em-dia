/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildBackupSnapshot,
  validateBackupSnapshot,
} from '@/storage/backupSnapshot';
import type { FinanceDataBundle } from '@/storage/repository';
import type { AppSettings, EntryItem } from '@/types/finance';
import { applyBillPaidWithCard } from '@/utils/financeRules';

const TEST_SETTINGS: AppSettings = {
  themeMode: 'system',
  largeText: false,
  notificationsEnabled: true,
  notifyDaysBefore: [3, 1, 0],
  notifyHour: 9,
  notifyMinute: 0,
  autoAddToCalendar: false,
  preferredCalendarId: null,
  preferredCalendarTitle: null,
  onboardingCompleted: true,
  userName: 'Miguel',
};

const FULL_ENTRY: EntryItem = {
  id: 'ent-full',
  month: '2026-12',
  kind: 'expense',
  title: 'Internet',
  amountCents: 12990,
  category: 'celular',
  incomeType: null,
  expenseType: 'bill',
  frequency: 'monthly',
  dueDate: '2026-12-20',
  isPaid: true,
  paidAt: '2026-12-12T10:00:00.000Z',
  cardId: null,
  installmentNumber: null,
  installmentTotal: null,
  installmentGroupId: null,
  recurringId: 'tpl-1',
  calendarEventId: 'cal-abc',
  paidWithCardId: 'card-1',
  paidWithCardInstallments: 3,
  sourceBillEntryId: null,
  notes: 'Pago no Nubank',
  createdAt: '2026-12-01T00:00:00.000Z',
};

test('backup JSON preserva todos os campos de EntryItem (incl. pago no cartão)', () => {
  const cardEntries = applyBillPaidWithCard({
    bill: { ...FULL_ENTRY, isPaid: false, paidWithCardId: null, paidWithCardInstallments: null },
    card: {
      id: 'card-1',
      name: 'Nubank',
      color: '#7C3AED',
      closingDay: 3,
      dueDay: 10,
      limitCents: 100000,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    installments: 3,
    purchaseDate: '2026-12-12',
    createdAt: '2026-12-12T10:00:00.000Z',
    idPrefix: 'persist',
  }).cardEntries;

  const bundle: FinanceDataBundle = {
    cards: [
      {
        id: 'card-1',
        name: 'Nubank',
        color: '#7C3AED',
        closingDay: 3,
        dueDay: 10,
        limitCents: 100000,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    recurringTemplates: [
      {
        id: 'tpl-1',
        kind: 'expense',
        title: 'Internet',
        amountCents: 12990,
        category: 'celular',
        expenseType: 'bill',
        dueDay: 20,
        startMonth: '2026-01',
        active: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    entries: [FULL_ENTRY, ...cardEntries],
    cardStatements: [
      {
        cardId: 'card-1',
        month: '2026-12',
        dueDate: '2026-12-10',
        paidAt: null,
        calendarEventId: 'cal-fatura',
      },
    ],
    expenseLists: [
      {
        id: 'list-1',
        title: 'Mercado',
        description: 'Compras da semana',
        icon: 'cart',
        color: '#0E9F77',
        linkedEntryId: 'ent-linked',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    expenseListItems: [
      {
        id: 'item-1',
        listId: 'list-1',
        title: 'Arroz',
        amountCents: 2500,
        quantity: 2,
        checked: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    skippedRecurring: [{ recurringId: 'tpl-1', month: '2026-11' }],
    savingsGoals: [
      {
        id: 'goal-1',
        title: 'Reserva',
        targetCents: 300000,
        deadlineMonth: '2027-06',
        archived: false,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    savingsDeposits: [
      {
        id: 'dep-1',
        goalId: 'goal-1',
        amountCents: 5000,
        date: '2026-12-10',
        note: null,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ],
  };

  const snapshot = buildBackupSnapshot(bundle, TEST_SETTINGS);
  const restored = validateBackupSnapshot(JSON.stringify(snapshot));

  const bill = restored.entries.find((e) => e.id === 'ent-full');
  assert.ok(bill);
  assert.equal(bill.paidWithCardId, 'card-1');
  assert.equal(bill.paidWithCardInstallments, 3);
  assert.equal(bill.calendarEventId, 'cal-abc');
  assert.equal(bill.recurringId, 'tpl-1');
  assert.equal(bill.notes, 'Pago no Nubank');

  const parcels = restored.entries.filter((e) => e.sourceBillEntryId === 'ent-full');
  assert.equal(parcels.length, 3);
  assert.ok(parcels.every((p) => p.cardId === 'card-1'));

  assert.equal(restored.cards.length, 1);
  assert.equal(restored.recurringTemplates[0]?.active, true);
  assert.equal(restored.cardStatements[0]?.calendarEventId, 'cal-fatura');
  assert.equal(restored.expenseLists[0]?.linkedEntryId, 'ent-linked');
  assert.equal(restored.expenseListItems[0]?.checked, true);
  assert.equal(restored.skippedRecurring[0]?.month, '2026-11');
  assert.equal(restored.savingsGoals[0]?.title, 'Reserva');
  assert.equal(restored.savingsGoals[0]?.targetCents, 300000);
  assert.equal(restored.savingsDeposits[0]?.amountCents, 5000);
  assert.equal(restored.settings?.userName, 'Miguel');
  assert.equal(restored.settings?.themeMode, 'system');
  assert.equal(JSON.stringify(snapshot).includes('sk-or-'), false);
});

test('backup antigo sem cofrinho restaura com listas vazias', () => {
  const legacy = {
    version: 1,
    exportedAt: '2026-01-01T00:00:00.000Z',
    cards: [],
    recurringTemplates: [],
    entries: [],
  };
  const restored = validateBackupSnapshot(JSON.stringify(legacy));
  assert.deepEqual(restored.savingsGoals, []);
  assert.deepEqual(restored.savingsDeposits, []);
});

test('checklist de campos EntryItem cobertos pelo upsert SQLite (23 colunas)', () => {
  // Mantém alinhado com ENTRY_UPSERT_SQL / entryUpsertParams em sqliteRepository.ts
  const expectedKeys: Array<keyof EntryItem> = [
    'id',
    'month',
    'kind',
    'title',
    'amountCents',
    'category',
    'incomeType',
    'expenseType',
    'frequency',
    'dueDate',
    'isPaid',
    'paidAt',
    'cardId',
    'installmentNumber',
    'installmentTotal',
    'installmentGroupId',
    'recurringId',
    'calendarEventId',
    'paidWithCardId',
    'paidWithCardInstallments',
    'sourceBillEntryId',
    'notes',
    'createdAt',
  ];

  for (const key of expectedKeys) {
    assert.ok(key in FULL_ENTRY, `campo ausente no EntryItem de referência: ${key}`);
  }
  assert.equal(expectedKeys.length, 23);
  assert.equal(Object.keys(FULL_ENTRY).length, 23);
});
