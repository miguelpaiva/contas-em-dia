import type { FinanceDataBundle } from '@/storage/index';

export const EMPTY_DATA: FinanceDataBundle = {
  cards: [],
  recurringTemplates: [],
  entries: [],
  cardStatements: [],
  expenseLists: [],
  expenseListItems: [],
  skippedRecurring: [],
  savingsGoals: [],
  savingsDeposits: [],
};