export type MonthKey = `${number}-${string}`;

export type TransactionKind = 'income' | 'expense';

export type EntryFrequency = 'once' | 'monthly';

export type ExpenseType =
  | 'bill' // Conta da casa (luz, água, internet, boleto)
  | 'rent' // Aluguel ou moradia
  | 'card' // Compra no cartão de crédito
  | 'single' // Gasto único (mercado, farmácia, lanche)
  | 'recurring'; // Outro gasto fixo todo mês

export type IncomeType =
  | 'salary' // Salário
  | 'advance' // Vale / Adiantamento
  | 'extra' // Bico / Hora extra / Freela
  | 'benefit' // Aposentadoria / Auxílio / Pensão
  | 'other'; // Venda ou outro dinheiro

export type CategoryId =
  | 'casa'
  | 'contas'
  | 'mercado'
  | 'cartao'
  | 'saude'
  | 'transporte'
  | 'celular'
  | 'familia'
  | 'lazer'
  | 'salario'
  | 'extra'
  | 'beneficio'
  | 'outros';

export interface CreditCard {
  id: string;
  name: string;
  color: string;
  closingDay: number;
  dueDay: number;
  limitCents: number | null;
  createdAt: string;
}

export interface RecurringTemplate {
  id: string;
  kind: TransactionKind;
  title: string;
  amountCents: number;
  category: CategoryId;
  incomeType?: IncomeType | null;
  expenseType?: ExpenseType | null;
  dueDay: number;
  cardId?: string | null;
  notes?: string | null;
  startMonth: MonthKey;
  endMonth?: MonthKey | null;
  active: boolean;
  createdAt: string;
}

export interface EntryItem {
  id: string;
  month: MonthKey;
  kind: TransactionKind;
  title: string;
  amountCents: number;
  category: CategoryId;
  incomeType?: IncomeType | null;
  expenseType?: ExpenseType | null;
  frequency: EntryFrequency;
  dueDate: string; // YYYY-MM-DD
  isPaid: boolean;
  paidAt?: string | null;
  cardId?: string | null;
  installmentNumber?: number | null;
  installmentTotal?: number | null;
  installmentGroupId?: string | null;
  recurringId?: string | null;
  calendarEventId?: string | null;
  paidWithCardId?: string | null;
  paidWithCardInstallments?: number | null;
  sourceBillEntryId?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface CardStatementStatus {
  cardId: string;
  month: MonthKey;
  dueDate: string;
  paidAt?: string | null;
  calendarEventId?: string | null;
}

export interface ExpenseList {
  id: string;
  title: string;
  description?: string | null;
  icon: string;
  color: string;
  linkedEntryId?: string | null;
  createdAt: string;
}

export interface ExpenseListItem {
  id: string;
  listId: string;
  title: string;
  amountCents: number;
  quantity: number;
  checked: boolean;
  createdAt: string;
}

export interface SkippedRecurring {
  recurringId: string;
  month: MonthKey;
}

/** Meta de guardar dinheiro dentro do app. Não é conta de banco nem investimento. */
export interface SavingsGoal {
  id: string;
  title: string;
  targetCents: number;
  deadlineMonth?: MonthKey | null;
  archived: boolean;
  createdAt: string;
}

/** Valor que a pessoa marcou como separado para uma meta. */
export interface SavingsDeposit {
  id: string;
  goalId: string;
  amountCents: number;
  date: string; // YYYY-MM-DD
  note?: string | null;
  createdAt: string;
}

export type ThemePreference = 'light' | 'dark' | 'system';

export interface AppSettings {
  themeMode: ThemePreference;
  largeText: boolean;
  notificationsEnabled: boolean;
  notifyDaysBefore: number[];
  notifyHour: number;
  notifyMinute: number;
  autoAddToCalendar: boolean;
  preferredCalendarId: string | null;
  preferredCalendarTitle: string | null;
  onboardingCompleted: boolean;
  userName: string;
}

export interface AppBackupSnapshot {
  version: number;
  exportedAt: string;
  cards: CreditCard[];
  recurringTemplates: RecurringTemplate[];
  entries: EntryItem[];
  cardStatements: CardStatementStatus[];
  expenseLists: ExpenseList[];
  expenseListItems: ExpenseListItem[];
  skippedRecurring: SkippedRecurring[];
  savingsGoals: SavingsGoal[];
  savingsDeposits: SavingsDeposit[];
  settings?: Partial<AppSettings>;
}
