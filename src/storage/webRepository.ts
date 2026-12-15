import AsyncStorage from '@react-native-async-storage/async-storage';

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

import type { FinanceDataBundle, FinanceRepository } from './repository';

const WEB_STORAGE_KEY = '@contasemdia/web_db_v1';

function emptyBundle(): FinanceDataBundle {
  return {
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
}

export class WebFinanceRepository implements FinanceRepository {
  private cache: FinanceDataBundle = emptyBundle();

  private async persist(): Promise<void> {
    await AsyncStorage.setItem(WEB_STORAGE_KEY, JSON.stringify(this.cache));
  }

  async init(): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(WEB_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<FinanceDataBundle>;
        this.cache = {
          cards: parsed.cards ?? [],
          recurringTemplates: parsed.recurringTemplates ?? [],
          entries: parsed.entries ?? [],
          cardStatements: parsed.cardStatements ?? [],
          expenseLists: parsed.expenseLists ?? [],
          expenseListItems: parsed.expenseListItems ?? [],
          skippedRecurring: parsed.skippedRecurring ?? [],
          savingsGoals: parsed.savingsGoals ?? [],
          savingsDeposits: parsed.savingsDeposits ?? [],
        };
      }
    } catch {
      this.cache = emptyBundle();
    }
  }

  async loadAll(): Promise<FinanceDataBundle> {
    return {
      cards: [...this.cache.cards],
      recurringTemplates: [...this.cache.recurringTemplates],
      entries: [...this.cache.entries],
      cardStatements: [...this.cache.cardStatements],
      expenseLists: [...this.cache.expenseLists],
      expenseListItems: [...this.cache.expenseListItems],
      skippedRecurring: [...this.cache.skippedRecurring],
      savingsGoals: [...this.cache.savingsGoals],
      savingsDeposits: [...this.cache.savingsDeposits],
    };
  }

  async upsertEntry(entry: EntryItem): Promise<void> {
    const idx = this.cache.entries.findIndex((e) => e.id === entry.id);
    if (idx >= 0) this.cache.entries[idx] = entry;
    else this.cache.entries.push(entry);
    await this.persist();
  }

  async upsertEntries(entries: EntryItem[]): Promise<void> {
    for (const entry of entries) {
      const idx = this.cache.entries.findIndex((e) => e.id === entry.id);
      if (idx >= 0) this.cache.entries[idx] = entry;
      else this.cache.entries.push(entry);
    }
    await this.persist();
  }

  async deleteEntry(id: string): Promise<void> {
    this.cache.entries = this.cache.entries.filter((e) => e.id !== id);
    await this.persist();
  }

  async deleteEntriesBySourceBillEntryId(sourceBillEntryId: string): Promise<void> {
    this.cache.entries = this.cache.entries.filter(
      (e) => e.sourceBillEntryId !== sourceBillEntryId
    );
    await this.persist();
  }

  async deleteEntriesByInstallmentGroup(groupId: string): Promise<void> {
    this.cache.entries = this.cache.entries.filter((e) => e.installmentGroupId !== groupId);
    await this.persist();
  }

  async deleteEntriesByRecurringAfterMonth(recurringId: string, fromMonth: MonthKey): Promise<void> {
    this.cache.entries = this.cache.entries.filter(
      (e) => !(e.recurringId === recurringId && e.month >= fromMonth)
    );
    await this.persist();
  }

  async upsertRecurringTemplate(template: RecurringTemplate): Promise<void> {
    const idx = this.cache.recurringTemplates.findIndex((t) => t.id === template.id);
    if (idx >= 0) this.cache.recurringTemplates[idx] = template;
    else this.cache.recurringTemplates.push(template);
    await this.persist();
  }

  async deleteRecurringTemplate(id: string): Promise<void> {
    this.cache.recurringTemplates = this.cache.recurringTemplates.filter((t) => t.id !== id);
    this.cache.skippedRecurring = this.cache.skippedRecurring.filter((s) => s.recurringId !== id);
    await this.persist();
  }

  async addSkippedRecurring(item: SkippedRecurring): Promise<void> {
    const exists = this.cache.skippedRecurring.some(
      (s) => s.recurringId === item.recurringId && s.month === item.month
    );
    if (!exists) {
      this.cache.skippedRecurring.push(item);
      await this.persist();
    }
  }

  async upsertCard(card: CreditCard): Promise<void> {
    const idx = this.cache.cards.findIndex((c) => c.id === card.id);
    if (idx >= 0) this.cache.cards[idx] = card;
    else this.cache.cards.push(card);
    await this.persist();
  }

  async deleteCard(id: string): Promise<void> {
    this.cache.cards = this.cache.cards.filter((c) => c.id !== id);
    this.cache.cardStatements = this.cache.cardStatements.filter((s) => s.cardId !== id);
    await this.persist();
  }

  async upsertCardStatement(status: CardStatementStatus): Promise<void> {
    const idx = this.cache.cardStatements.findIndex(
      (s) => s.cardId === status.cardId && s.month === status.month
    );
    if (idx >= 0) this.cache.cardStatements[idx] = status;
    else this.cache.cardStatements.push(status);
    await this.persist();
  }

  async upsertExpenseList(list: ExpenseList): Promise<void> {
    const idx = this.cache.expenseLists.findIndex((l) => l.id === list.id);
    if (idx >= 0) this.cache.expenseLists[idx] = list;
    else this.cache.expenseLists.unshift(list);
    await this.persist();
  }

  async deleteExpenseList(id: string): Promise<void> {
    this.cache.expenseLists = this.cache.expenseLists.filter((l) => l.id !== id);
    this.cache.expenseListItems = this.cache.expenseListItems.filter((i) => i.listId !== id);
    await this.persist();
  }

  async upsertExpenseListItem(item: ExpenseListItem): Promise<void> {
    const idx = this.cache.expenseListItems.findIndex((i) => i.id === item.id);
    if (idx >= 0) this.cache.expenseListItems[idx] = item;
    else this.cache.expenseListItems.push(item);
    await this.persist();
  }

  async deleteExpenseListItem(id: string): Promise<void> {
    this.cache.expenseListItems = this.cache.expenseListItems.filter((i) => i.id !== id);
    await this.persist();
  }

  async upsertSavingsGoal(goal: SavingsGoal): Promise<void> {
    const idx = this.cache.savingsGoals.findIndex((g) => g.id === goal.id);
    if (idx >= 0) this.cache.savingsGoals[idx] = goal;
    else this.cache.savingsGoals.push(goal);
    await this.persist();
  }

  async deleteSavingsGoal(id: string): Promise<void> {
    this.cache.savingsGoals = this.cache.savingsGoals.filter((g) => g.id !== id);
    this.cache.savingsDeposits = this.cache.savingsDeposits.filter((d) => d.goalId !== id);
    await this.persist();
  }

  async upsertSavingsDeposit(deposit: SavingsDeposit): Promise<void> {
    const idx = this.cache.savingsDeposits.findIndex((d) => d.id === deposit.id);
    if (idx >= 0) this.cache.savingsDeposits[idx] = deposit;
    else this.cache.savingsDeposits.unshift(deposit);
    await this.persist();
  }

  async deleteSavingsDeposit(id: string): Promise<void> {
    this.cache.savingsDeposits = this.cache.savingsDeposits.filter((d) => d.id !== id);
    await this.persist();
  }

  async replaceAllData(
    snapshot: Omit<AppBackupSnapshot, 'version' | 'exportedAt' | 'settings'>
  ): Promise<void> {
    this.cache = {
      cards: [...snapshot.cards],
      recurringTemplates: [...snapshot.recurringTemplates],
      entries: [...snapshot.entries],
      cardStatements: [...snapshot.cardStatements],
      expenseLists: [...snapshot.expenseLists],
      expenseListItems: [...snapshot.expenseListItems],
      skippedRecurring: [...snapshot.skippedRecurring],
      savingsGoals: [...(snapshot.savingsGoals ?? [])],
      savingsDeposits: [...(snapshot.savingsDeposits ?? [])],
    };
    await this.persist();
  }

  async clearAllData(): Promise<void> {
    this.cache = emptyBundle();
    await this.persist();
  }
}
