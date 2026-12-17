import type { AppTheme } from '@/constants/theme';
import type {
  AppBackupSnapshot,
  AppSettings,
  CardStatementStatus,
  CategoryId,
  CreditCard,
  EntryItem,
  ExpenseList,
  ExpenseListItem,
  ExpenseType,
  IncomeType,
  MonthKey,
  RecurringTemplate,
  SavingsDeposit,
  SavingsGoal,
  TransactionKind,
} from '@/types/finance';
import type {
  CardStatementSummary,
  MonthSummary,
} from '@/utils/financeRules';

export interface CreateEntryInput {
  kind: TransactionKind;
  title: string;
  amountCents: number;
  category: CategoryId;
  incomeType?: IncomeType | null;
  expenseType?: ExpenseType | null;
  dueDate: string; // YYYY-MM-DD
  isMonthly: boolean;
  isPaid: boolean;
  cardId?: string | null;
  installments?: number;
  /** Conta já paga no cartão (boleto/luz etc.) — gera fatura sem double-count */
  paidWithCardId?: string | null;
  paidWithCardInstallments?: number;
  notes?: string;
  addToCalendar?: boolean;
}

export type DeleteEntryMode = 'single' | 'stop_future' | 'installment_group';

export interface FinanceContextValue {
  ready: boolean;
  theme: AppTheme;
  settings: AppSettings;
  currentMonth: MonthKey;
  monthLabel: string;
  cards: CreditCard[];
  recurringTemplates: RecurringTemplate[];
  allEntries: EntryItem[];
  monthEntries: EntryItem[];
  monthSummary: MonthSummary;
  cardStatements: CardStatementStatus[];
  cardSummaries: CardStatementSummary[];
  expenseLists: ExpenseList[];
  expenseListItems: ExpenseListItem[];
  savingsGoals: SavingsGoal[];
  savingsDeposits: SavingsDeposit[];
  totalDataCount: number;

  setMonth: (month: MonthKey) => void;
  shiftMonth: (delta: number) => void;
  goToCurrentMonth: () => void;

  createEntry: (input: CreateEntryInput) => Promise<{
    createdEntries: EntryItem[];
    calendarMessage?: string;
  }>;
  updateEntry: (
    existing: EntryItem,
    patch: {
      title: string;
      amountCents: number;
      category: CategoryId;
      dueDate: string;
      isPaid: boolean;
      notes?: string;
      updateFutureRecurring?: boolean;
    }
  ) => Promise<void>;
  togglePaid: (entry: EntryItem) => Promise<void>;
  payEntryWithCard: (
    entry: EntryItem,
    cardId: string,
    installments?: number,
    purchaseDate?: string
  ) => Promise<{ bill: EntryItem; cardEntries: EntryItem[] }>;
  deleteEntry: (entry: EntryItem, mode: DeleteEntryMode) => Promise<void>;

  saveEntryToCalendar: (entry: EntryItem) => Promise<string>;
  openEntryInGoogleCalendar: (entry: EntryItem) => Promise<void>;
  exportMonthToIcs: () => Promise<number>;
  saveCardStatementToCalendar: (cardId: string, month: MonthKey) => Promise<string>;
  openCardStatementInGoogleCalendar: (cardId: string, month: MonthKey) => Promise<void>;

  saveCard: (card: Omit<CreditCard, 'id' | 'createdAt'> & { id?: string }) => Promise<CreditCard>;
  deleteCard: (cardId: string) => Promise<void>;
  payCardStatement: (cardId: string, month: MonthKey, markAsPaid?: boolean) => Promise<void>;

  createExpenseList: (input: {
    title: string;
    description?: string;
    icon: string;
    color: string;
  }) => Promise<ExpenseList>;
  deleteExpenseList: (listId: string) => Promise<void>;
  addOrUpdateListItem: (input: {
    id?: string;
    listId: string;
    title: string;
    amountCents: number;
    quantity?: number;
    checked?: boolean;
  }) => Promise<void>;
  toggleListItem: (item: ExpenseListItem) => Promise<void>;
  deleteListItem: (itemId: string) => Promise<void>;
  launchListIntoMonthExpenses: (listId: string, onlyChecked: boolean) => Promise<EntryItem>;

  saveSavingsGoal: (input: {
    id?: string;
    title: string;
    targetCents: number;
    deadlineMonth?: MonthKey | null;
    archived?: boolean;
  }) => Promise<SavingsGoal>;
  deleteSavingsGoal: (goalId: string) => Promise<void>;
  addSavingsDeposit: (input: {
    goalId: string;
    amountCents: number;
    date?: string;
    note?: string;
  }) => Promise<SavingsDeposit>;
  deleteSavingsDeposit: (depositId: string) => Promise<void>;

  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  enableNotificationsWithPrompt: () => Promise<boolean>;
  loadSampleData: () => Promise<void>;
  clearAllData: () => Promise<void>;
  exportBackup: (options?: { password?: string }) => Promise<void>;
  /** password + encryptedFile when restoring a previously picked encrypted backup */
  importBackup: (
    password?: string,
    encryptedFile?: import('@/storage/encryptedBackup').EncryptedBackupFile
  ) => Promise<boolean>;
  pushToCloud: () => Promise<string>;
  pullFromCloud: () => Promise<boolean>;
  applySnapshot: (snapshot: AppBackupSnapshot) => Promise<void>;
  cloudBackupUpdatedAt: string | null;
  refreshCloudMeta: () => Promise<void>;
}