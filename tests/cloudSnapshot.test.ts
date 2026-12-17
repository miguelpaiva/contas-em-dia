/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildBackupSnapshot, validateBackupSnapshot } from '@/storage/backupSnapshot';
import type { FinanceDataBundle } from '@/storage/repository';
import type { AppSettings } from '@/types/finance';

/**
 * Garante que o payload enviado/recebido da tabela user_backups
 * (JSONB) sobrevive ao mesmo validador usado no pull da nuvem.
 */
const SETTINGS: AppSettings = {
  themeMode: 'light',
  largeText: true,
  notificationsEnabled: true,
  notifyDaysBefore: [1, 0],
  notifyHour: 8,
  notifyMinute: 0,
  autoAddToCalendar: true,
  preferredCalendarId: 'cal-1',
  preferredCalendarTitle: 'Pessoal',
  onboardingCompleted: false,
  userName: 'Ana',
};

const BUNDLE: FinanceDataBundle = {
  cards: [
    {
      id: 'c1',
      name: 'Nubank',
      color: '#820AD1',
      closingDay: 1,
      dueDay: 10,
      limitCents: 500000,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  recurringTemplates: [],
  entries: [],
  cardStatements: [],
  expenseLists: [],
  expenseListItems: [],
  skippedRecurring: [],
  savingsGoals: [
    {
      id: 'g1',
      title: 'Reserva',
      targetCents: 100000,
      deadlineMonth: '2026-12',
      archived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  savingsDeposits: [],
};

test('snapshot da nuvem: JSONB roundtrip via validateBackupSnapshot', () => {
  const snapshot = buildBackupSnapshot(BUNDLE, SETTINGS);
  const asStored = JSON.parse(JSON.stringify(snapshot));
  const restored = validateBackupSnapshot(JSON.stringify(asStored));

  assert.equal(restored.version, 1);
  assert.equal(restored.cards[0].name, 'Nubank');
  assert.equal(restored.savingsGoals[0].title, 'Reserva');
  assert.equal(restored.settings?.userName, 'Ana');
  assert.equal(restored.settings?.largeText, true);
});

test('validateBackupSnapshot rejeita payload sem arrays obrigatórios', () => {
  assert.throws(
    () => validateBackupSnapshot(JSON.stringify({ version: 1, entries: [] })),
    /cópia de segurança|não parece/
  );
});
