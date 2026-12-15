import type {
  AppBackupSnapshot,
  CardStatementStatus,
  CreditCard,
  EntryItem,
  ExpenseList,
  ExpenseListItem,
  MonthKey,
  RecurringTemplate,
  SavingsDeposit,
  SavingsGoal,
  SkippedRecurring,
} from '@/types/finance';

export interface FinanceDataBundle {
  cards: CreditCard[];
  recurringTemplates: RecurringTemplate[];
  entries: EntryItem[];
  cardStatements: CardStatementStatus[];
  expenseLists: ExpenseList[];
  expenseListItems: ExpenseListItem[];
  skippedRecurring: SkippedRecurring[];
  savingsGoals: SavingsGoal[];
  savingsDeposits: SavingsDeposit[];
}

export interface FinanceRepository {
  init(): Promise<void>;
  loadAll(): Promise<FinanceDataBundle>;

  // Entries
  upsertEntry(entry: EntryItem): Promise<void>;
  upsertEntries(entries: EntryItem[]): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  deleteEntriesBySourceBillEntryId(sourceBillEntryId: string): Promise<void>;
  deleteEntriesByInstallmentGroup(groupId: string): Promise<void>;
  deleteEntriesByRecurringAfterMonth(recurringId: string, fromMonth: MonthKey): Promise<void>;

  // Recurring templates
  upsertRecurringTemplate(template: RecurringTemplate): Promise<void>;
  deleteRecurringTemplate(id: string): Promise<void>;
  addSkippedRecurring(item: SkippedRecurring): Promise<void>;

  // Credit cards & statements
  upsertCard(card: CreditCard): Promise<void>;
  deleteCard(id: string): Promise<void>;
  upsertCardStatement(status: CardStatementStatus): Promise<void>;

  // Expense lists
  upsertExpenseList(list: ExpenseList): Promise<void>;
  deleteExpenseList(id: string): Promise<void>;
  upsertExpenseListItem(item: ExpenseListItem): Promise<void>;
  deleteExpenseListItem(id: string): Promise<void>;

  // Cofrinho
  upsertSavingsGoal(goal: SavingsGoal): Promise<void>;
  deleteSavingsGoal(id: string): Promise<void>;
  upsertSavingsDeposit(deposit: SavingsDeposit): Promise<void>;
  deleteSavingsDeposit(id: string): Promise<void>;

  // Backup / Reset
  replaceAllData(snapshot: Omit<AppBackupSnapshot, 'version' | 'exportedAt' | 'settings'>): Promise<void>;
  clearAllData(): Promise<void>;
}
