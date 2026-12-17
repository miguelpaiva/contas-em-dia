/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildBackupSnapshot } from '@/storage/backupSnapshot';
import {
  decryptBackupSnapshot,
  encryptBackupSnapshot,
  isEncryptedBackupFile,
} from '@/storage/encryptedBackup';
import type { FinanceDataBundle } from '@/storage/repository';
import type { AppSettings } from '@/types/finance';

const SETTINGS: AppSettings = {
  themeMode: 'system',
  largeText: false,
  notificationsEnabled: false,
  notifyDaysBefore: [0],
  notifyHour: 9,
  notifyMinute: 0,
  autoAddToCalendar: false,
  preferredCalendarId: null,
  preferredCalendarTitle: null,
  onboardingCompleted: true,
  userName: 'Teste',
};

const BUNDLE: FinanceDataBundle = {
  cards: [],
  recurringTemplates: [],
  entries: [
    {
      id: 'e1',
      month: '2026-03',
      kind: 'expense',
      title: 'Luz',
      amountCents: 15000,
      category: 'contas',
      incomeType: null,
      expenseType: 'bill',
      frequency: 'once',
      dueDate: '2026-03-10',
      isPaid: false,
      paidAt: null,
      cardId: null,
      installmentNumber: null,
      installmentTotal: null,
      installmentGroupId: null,
      recurringId: null,
      calendarEventId: null,
      paidWithCardId: null,
      paidWithCardInstallments: null,
      sourceBillEntryId: null,
      notes: null,
      createdAt: '2026-03-01T00:00:00.000Z',
    },
  ],
  cardStatements: [],
  expenseLists: [],
  expenseListItems: [],
  skippedRecurring: [],
  savingsGoals: [],
  savingsDeposits: [],
};

test('encrypt/decrypt roundtrip preserva o snapshot', async () => {
  const snapshot = buildBackupSnapshot(BUNDLE, SETTINGS);
  const encrypted = await encryptBackupSnapshot(snapshot, 'segredo123');
  assert.equal(isEncryptedBackupFile(encrypted), true);

  const restored = await decryptBackupSnapshot(encrypted, 'segredo123');
  assert.equal(restored.entries.length, 1);
  assert.equal(restored.entries[0].title, 'Luz');
  assert.equal(restored.settings?.userName, 'Teste');
});

test('senha errada falha de forma clara', async () => {
  const snapshot = buildBackupSnapshot(BUNDLE, SETTINGS);
  const encrypted = await encryptBackupSnapshot(snapshot, 'segredo123');
  await assert.rejects(
    () => decryptBackupSnapshot(encrypted, 'outra'),
    /Senha incorreta|danificado/
  );
});

test('senha curta é rejeitada na exportação', async () => {
  const snapshot = buildBackupSnapshot(BUNDLE, SETTINGS);
  await assert.rejects(
    () => encryptBackupSnapshot(snapshot, '123'),
    /pelo menos 6/
  );
});
