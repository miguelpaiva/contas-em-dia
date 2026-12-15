import type { AppBackupSnapshot, AppSettings } from '@/types/finance';

import type { FinanceDataBundle } from './repository';

export function buildBackupSnapshot(
  data: FinanceDataBundle,
  settings: AppSettings
): AppBackupSnapshot {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    cards: data.cards,
    recurringTemplates: data.recurringTemplates,
    entries: data.entries,
    cardStatements: data.cardStatements,
    expenseLists: data.expenseLists,
    expenseListItems: data.expenseListItems,
    skippedRecurring: data.skippedRecurring,
    savingsGoals: data.savingsGoals,
    savingsDeposits: data.savingsDeposits,
    settings,
  };
}

export function validateBackupSnapshot(rawText: string): AppBackupSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('O arquivo escolhido não é um backup válido do Contas em Dia.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('O conteúdo do arquivo não tem os dados esperados.');
  }

  const obj = parsed as Record<string, unknown>;
  if (
    !Array.isArray(obj.entries) ||
    !Array.isArray(obj.cards) ||
    !Array.isArray(obj.recurringTemplates)
  ) {
    throw new Error(
      'Este arquivo não parece ser uma cópia de segurança feita pelo Contas em Dia.'
    );
  }

  return {
    version: typeof obj.version === 'number' ? obj.version : 1,
    exportedAt:
      typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    cards: obj.cards as AppBackupSnapshot['cards'],
    recurringTemplates:
      obj.recurringTemplates as AppBackupSnapshot['recurringTemplates'],
    entries: obj.entries as AppBackupSnapshot['entries'],
    cardStatements: Array.isArray(obj.cardStatements)
      ? (obj.cardStatements as AppBackupSnapshot['cardStatements'])
      : [],
    expenseLists: Array.isArray(obj.expenseLists)
      ? (obj.expenseLists as AppBackupSnapshot['expenseLists'])
      : [],
    expenseListItems: Array.isArray(obj.expenseListItems)
      ? (obj.expenseListItems as AppBackupSnapshot['expenseListItems'])
      : [],
    skippedRecurring: Array.isArray(obj.skippedRecurring)
      ? (obj.skippedRecurring as AppBackupSnapshot['skippedRecurring'])
      : [],
    savingsGoals: Array.isArray(obj.savingsGoals)
      ? (obj.savingsGoals as AppBackupSnapshot['savingsGoals'])
      : [],
    savingsDeposits: Array.isArray(obj.savingsDeposits)
      ? (obj.savingsDeposits as AppBackupSnapshot['savingsDeposits'])
      : [],
    settings:
      obj.settings && typeof obj.settings === 'object'
        ? (obj.settings as Partial<AppSettings>)
        : undefined,
  };
}
