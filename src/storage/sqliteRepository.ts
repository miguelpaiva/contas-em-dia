import * as SQLite from 'expo-sqlite';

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

const DB_NAME = 'contas_em_dia.db';

export class SqliteFinanceRepository implements FinanceRepository {
  private dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

  private async getDb(): Promise<SQLite.SQLiteDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = SQLite.openDatabaseAsync(DB_NAME);
    }
    return this.dbPromise;
  }

  async init(): Promise<void> {
    const db = await this.getDb();
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS credit_cards (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        closing_day INTEGER NOT NULL,
        due_day INTEGER NOT NULL,
        limit_cents INTEGER,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS recurring_templates (
        id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        amount_cents INTEGER NOT NULL,
        category TEXT NOT NULL,
        income_type TEXT,
        expense_type TEXT,
        due_day INTEGER NOT NULL,
        card_id TEXT,
        notes TEXT,
        start_month TEXT NOT NULL,
        end_month TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS entries (
        id TEXT PRIMARY KEY NOT NULL,
        month TEXT NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        amount_cents INTEGER NOT NULL,
        category TEXT NOT NULL,
        income_type TEXT,
        expense_type TEXT,
        frequency TEXT NOT NULL,
        due_date TEXT NOT NULL,
        is_paid INTEGER NOT NULL DEFAULT 0,
        paid_at TEXT,
        card_id TEXT,
        installment_number INTEGER,
        installment_total INTEGER,
        installment_group_id TEXT,
        recurring_id TEXT,
        calendar_event_id TEXT,
        paid_with_card_id TEXT,
        paid_with_card_installments INTEGER,
        source_bill_entry_id TEXT,
        notes TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_entries_month ON entries(month);
      CREATE INDEX IF NOT EXISTS idx_entries_card ON entries(card_id);
      CREATE INDEX IF NOT EXISTS idx_entries_source_bill ON entries(source_bill_entry_id);

      CREATE TABLE IF NOT EXISTS card_statements (
        card_id TEXT NOT NULL,
        month TEXT NOT NULL,
        due_date TEXT NOT NULL,
        paid_at TEXT,
        calendar_event_id TEXT,
        PRIMARY KEY (card_id, month)
      );

      CREATE TABLE IF NOT EXISTS expense_lists (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        linked_entry_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS expense_list_items (
        id TEXT PRIMARY KEY NOT NULL,
        list_id TEXT NOT NULL,
        title TEXT NOT NULL,
        amount_cents INTEGER NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        checked INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS skipped_recurring (
        recurring_id TEXT NOT NULL,
        month TEXT NOT NULL,
        PRIMARY KEY (recurring_id, month)
      );

      CREATE TABLE IF NOT EXISTS savings_goals (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        target_cents INTEGER NOT NULL,
        deadline_month TEXT,
        archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS savings_deposits (
        id TEXT PRIMARY KEY NOT NULL,
        goal_id TEXT NOT NULL,
        amount_cents INTEGER NOT NULL,
        date TEXT NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL
      );
    `);

    await this.ensureEntryColumns(db);
  }

  private async ensureEntryColumns(db: SQLite.SQLiteDatabase): Promise<void> {
    const columns = await db.getAllAsync<{ name: string }>(
      'PRAGMA table_info(entries)'
    );
    const names = new Set(columns.map((c) => c.name));
    const additions: Array<{ name: string; sql: string }> = [
      { name: 'paid_with_card_id', sql: 'ALTER TABLE entries ADD COLUMN paid_with_card_id TEXT' },
      {
        name: 'paid_with_card_installments',
        sql: 'ALTER TABLE entries ADD COLUMN paid_with_card_installments INTEGER',
      },
      {
        name: 'source_bill_entry_id',
        sql: 'ALTER TABLE entries ADD COLUMN source_bill_entry_id TEXT',
      },
    ];

    for (const col of additions) {
      if (!names.has(col.name)) {
        await db.execAsync(col.sql);
      }
    }

    await db.execAsync(
      'CREATE INDEX IF NOT EXISTS idx_entries_source_bill ON entries(source_bill_entry_id)'
    );
  }

  async loadAll(): Promise<FinanceDataBundle> {
    const db = await this.getDb();

    const cardRows = await db.getAllAsync<{
      id: string;
      name: string;
      color: string;
      closing_day: number;
      due_day: number;
      limit_cents: number | null;
      created_at: string;
    }>('SELECT * FROM credit_cards ORDER BY created_at ASC');

    const recurringRows = await db.getAllAsync<{
      id: string;
      kind: 'income' | 'expense';
      title: string;
      amount_cents: number;
      category: RecurringTemplate['category'];
      income_type: RecurringTemplate['incomeType'];
      expense_type: RecurringTemplate['expenseType'];
      due_day: number;
      card_id: string | null;
      notes: string | null;
      start_month: MonthKey;
      end_month: MonthKey | null;
      active: number;
      created_at: string;
    }>('SELECT * FROM recurring_templates ORDER BY created_at ASC');

    const entryRows = await db.getAllAsync<{
      id: string;
      month: MonthKey;
      kind: 'income' | 'expense';
      title: string;
      amount_cents: number;
      category: EntryItem['category'];
      income_type: EntryItem['incomeType'];
      expense_type: EntryItem['expenseType'];
      frequency: EntryItem['frequency'];
      due_date: string;
      is_paid: number;
      paid_at: string | null;
      card_id: string | null;
      installment_number: number | null;
      installment_total: number | null;
      installment_group_id: string | null;
      recurring_id: string | null;
      calendar_event_id: string | null;
      paid_with_card_id: string | null;
      paid_with_card_installments: number | null;
      source_bill_entry_id: string | null;
      notes: string | null;
      created_at: string;
    }>('SELECT * FROM entries ORDER BY due_date ASC, created_at ASC');

    const statementRows = await db.getAllAsync<{
      card_id: string;
      month: MonthKey;
      due_date: string;
      paid_at: string | null;
      calendar_event_id: string | null;
    }>('SELECT * FROM card_statements');

    const listRows = await db.getAllAsync<{
      id: string;
      title: string;
      description: string | null;
      icon: string;
      color: string;
      linked_entry_id: string | null;
      created_at: string;
    }>('SELECT * FROM expense_lists ORDER BY created_at DESC');

    const listItemRows = await db.getAllAsync<{
      id: string;
      list_id: string;
      title: string;
      amount_cents: number;
      quantity: number;
      checked: number;
      created_at: string;
    }>('SELECT * FROM expense_list_items ORDER BY created_at ASC');

    const skippedRows = await db.getAllAsync<{
      recurring_id: string;
      month: MonthKey;
    }>('SELECT * FROM skipped_recurring');

    const goalRows = await db.getAllAsync<{
      id: string;
      title: string;
      target_cents: number;
      deadline_month: MonthKey | null;
      archived: number;
      created_at: string;
    }>('SELECT * FROM savings_goals ORDER BY created_at ASC');

    const depositRows = await db.getAllAsync<{
      id: string;
      goal_id: string;
      amount_cents: number;
      date: string;
      note: string | null;
      created_at: string;
    }>('SELECT * FROM savings_deposits ORDER BY date DESC, created_at DESC');

    return {
      cards: cardRows.map((r) => ({
        id: r.id,
        name: r.name,
        color: r.color,
        closingDay: r.closing_day,
        dueDay: r.due_day,
        limitCents: r.limit_cents,
        createdAt: r.created_at,
      })),
      recurringTemplates: recurringRows.map((r) => ({
        id: r.id,
        kind: r.kind,
        title: r.title,
        amountCents: r.amount_cents,
        category: r.category,
        incomeType: r.income_type,
        expenseType: r.expense_type,
        dueDay: r.due_day,
        cardId: r.card_id,
        notes: r.notes,
        startMonth: r.start_month,
        endMonth: r.end_month,
        active: Boolean(r.active),
        createdAt: r.created_at,
      })),
      entries: entryRows.map((r) => ({
        id: r.id,
        month: r.month,
        kind: r.kind,
        title: r.title,
        amountCents: r.amount_cents,
        category: r.category,
        incomeType: r.income_type,
        expenseType: r.expense_type,
        frequency: r.frequency,
        dueDate: r.due_date,
        isPaid: Boolean(r.is_paid),
        paidAt: r.paid_at,
        cardId: r.card_id,
        installmentNumber: r.installment_number,
        installmentTotal: r.installment_total,
        installmentGroupId: r.installment_group_id,
        recurringId: r.recurring_id,
        calendarEventId: r.calendar_event_id,
        paidWithCardId: r.paid_with_card_id,
        paidWithCardInstallments: r.paid_with_card_installments,
        sourceBillEntryId: r.source_bill_entry_id,
        notes: r.notes,
        createdAt: r.created_at,
      })),
      cardStatements: statementRows.map((r) => ({
        cardId: r.card_id,
        month: r.month,
        dueDate: r.due_date,
        paidAt: r.paid_at,
        calendarEventId: r.calendar_event_id,
      })),
      expenseLists: listRows.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        icon: r.icon,
        color: r.color,
        linkedEntryId: r.linked_entry_id,
        createdAt: r.created_at,
      })),
      expenseListItems: listItemRows.map((r) => ({
        id: r.id,
        listId: r.list_id,
        title: r.title,
        amountCents: r.amount_cents,
        quantity: r.quantity,
        checked: Boolean(r.checked),
        createdAt: r.created_at,
      })),
      skippedRecurring: skippedRows.map((r) => ({
        recurringId: r.recurring_id,
        month: r.month,
      })),
      savingsGoals: goalRows.map((r) => ({
        id: r.id,
        title: r.title,
        targetCents: r.target_cents,
        deadlineMonth: r.deadline_month,
        archived: Boolean(r.archived),
        createdAt: r.created_at,
      })),
      savingsDeposits: depositRows.map((r) => ({
        id: r.id,
        goalId: r.goal_id,
        amountCents: r.amount_cents,
        date: r.date,
        note: r.note,
        createdAt: r.created_at,
      })),
    };
  }

  private entryUpsertParams(e: EntryItem): SQLite.SQLiteBindValue[] {
    return [
      e.id,
      e.month,
      e.kind,
      e.title,
      e.amountCents,
      e.category,
      e.incomeType ?? null,
      e.expenseType ?? null,
      e.frequency,
      e.dueDate,
      e.isPaid ? 1 : 0,
      e.paidAt ?? null,
      e.cardId ?? null,
      e.installmentNumber ?? null,
      e.installmentTotal ?? null,
      e.installmentGroupId ?? null,
      e.recurringId ?? null,
      e.calendarEventId ?? null,
      e.paidWithCardId ?? null,
      e.paidWithCardInstallments ?? null,
      e.sourceBillEntryId ?? null,
      e.notes ?? null,
      e.createdAt,
    ];
  }

  private static readonly ENTRY_UPSERT_SQL = `INSERT OR REPLACE INTO entries (
        id, month, kind, title, amount_cents, category, income_type, expense_type,
        frequency, due_date, is_paid, paid_at, card_id, installment_number,
        installment_total, installment_group_id, recurring_id, calendar_event_id,
        paid_with_card_id, paid_with_card_installments, source_bill_entry_id, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  private async upsertEntryStatement(db: SQLite.SQLiteDatabase, e: EntryItem): Promise<void> {
    await db.runAsync(SqliteFinanceRepository.ENTRY_UPSERT_SQL, this.entryUpsertParams(e));
  }

  async upsertEntry(entry: EntryItem): Promise<void> {
    const db = await this.getDb();
    await this.upsertEntryStatement(db, entry);
  }

  async upsertEntries(entries: EntryItem[]): Promise<void> {
    if (entries.length === 0) return;
    const db = await this.getDb();
    await db.withExclusiveTransactionAsync(async (txn) => {
      for (const entry of entries) {
        await txn.runAsync(
          SqliteFinanceRepository.ENTRY_UPSERT_SQL,
          this.entryUpsertParams(entry)
        );
      }
    });
  }

  async deleteEntry(id: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM entries WHERE id = ?', [id]);
  }

  async deleteEntriesBySourceBillEntryId(sourceBillEntryId: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM entries WHERE source_bill_entry_id = ?', [
      sourceBillEntryId,
    ]);
  }

  async deleteEntriesByInstallmentGroup(groupId: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM entries WHERE installment_group_id = ?', [groupId]);
  }

  async deleteEntriesByRecurringAfterMonth(recurringId: string, fromMonth: MonthKey): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM entries WHERE recurring_id = ? AND month >= ?', [
      recurringId,
      fromMonth,
    ]);
  }

  async upsertRecurringTemplate(t: RecurringTemplate): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO recurring_templates (
        id, kind, title, amount_cents, category, income_type, expense_type,
        due_day, card_id, notes, start_month, end_month, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        t.id,
        t.kind,
        t.title,
        t.amountCents,
        t.category,
        t.incomeType ?? null,
        t.expenseType ?? null,
        t.dueDay,
        t.cardId ?? null,
        t.notes ?? null,
        t.startMonth,
        t.endMonth ?? null,
        t.active ? 1 : 0,
        t.createdAt,
      ]
    );
  }

  async deleteRecurringTemplate(id: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM recurring_templates WHERE id = ?', [id]);
    await db.runAsync('DELETE FROM skipped_recurring WHERE recurring_id = ?', [id]);
  }

  async addSkippedRecurring(item: SkippedRecurring): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO skipped_recurring (recurring_id, month) VALUES (?, ?)',
      [item.recurringId, item.month]
    );
  }

  async upsertCard(c: CreditCard): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO credit_cards (
        id, name, color, closing_day, due_day, limit_cents, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [c.id, c.name, c.color, c.closingDay, c.dueDay, c.limitCents ?? null, c.createdAt]
    );
  }

  async deleteCard(id: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM credit_cards WHERE id = ?', [id]);
    await db.runAsync('DELETE FROM card_statements WHERE card_id = ?', [id]);
  }

  async upsertCardStatement(s: CardStatementStatus): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO card_statements (
        card_id, month, due_date, paid_at, calendar_event_id
      ) VALUES (?, ?, ?, ?, ?)`,
      [s.cardId, s.month, s.dueDate, s.paidAt ?? null, s.calendarEventId ?? null]
    );
  }

  async upsertExpenseList(list: ExpenseList): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO expense_lists (
        id, title, description, icon, color, linked_entry_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        list.id,
        list.title,
        list.description ?? null,
        list.icon,
        list.color,
        list.linkedEntryId ?? null,
        list.createdAt,
      ]
    );
  }

  async deleteExpenseList(id: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM expense_list_items WHERE list_id = ?', [id]);
    await db.runAsync('DELETE FROM expense_lists WHERE id = ?', [id]);
  }

  async upsertExpenseListItem(item: ExpenseListItem): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO expense_list_items (
        id, list_id, title, amount_cents, quantity, checked, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.listId,
        item.title,
        item.amountCents,
        item.quantity,
        item.checked ? 1 : 0,
        item.createdAt,
      ]
    );
  }

  async deleteExpenseListItem(id: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM expense_list_items WHERE id = ?', [id]);
  }

  async upsertSavingsGoal(goal: SavingsGoal): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO savings_goals (
        id, title, target_cents, deadline_month, archived, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        goal.id,
        goal.title,
        goal.targetCents,
        goal.deadlineMonth ?? null,
        goal.archived ? 1 : 0,
        goal.createdAt,
      ]
    );
  }

  async deleteSavingsGoal(id: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM savings_deposits WHERE goal_id = ?', [id]);
    await db.runAsync('DELETE FROM savings_goals WHERE id = ?', [id]);
  }

  async upsertSavingsDeposit(deposit: SavingsDeposit): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO savings_deposits (
        id, goal_id, amount_cents, date, note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        deposit.id,
        deposit.goalId,
        deposit.amountCents,
        deposit.date,
        deposit.note ?? null,
        deposit.createdAt,
      ]
    );
  }

  async deleteSavingsDeposit(id: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM savings_deposits WHERE id = ?', [id]);
  }

  async replaceAllData(
    snapshot: Omit<AppBackupSnapshot, 'version' | 'exportedAt' | 'settings'>
  ): Promise<void> {
    const db = await this.getDb();
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.execAsync(`
        DELETE FROM credit_cards;
        DELETE FROM recurring_templates;
        DELETE FROM entries;
        DELETE FROM card_statements;
        DELETE FROM expense_lists;
        DELETE FROM expense_list_items;
        DELETE FROM skipped_recurring;
        DELETE FROM savings_deposits;
        DELETE FROM savings_goals;
      `);

      for (const c of snapshot.cards) {
        await txn.runAsync(
          `INSERT INTO credit_cards (id, name, color, closing_day, due_day, limit_cents, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [c.id, c.name, c.color, c.closingDay, c.dueDay, c.limitCents ?? null, c.createdAt]
        );
      }

      for (const t of snapshot.recurringTemplates) {
        await txn.runAsync(
          `INSERT INTO recurring_templates (id, kind, title, amount_cents, category, income_type, expense_type, due_day, card_id, notes, start_month, end_month, active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            t.id,
            t.kind,
            t.title,
            t.amountCents,
            t.category,
            t.incomeType ?? null,
            t.expenseType ?? null,
            t.dueDay,
            t.cardId ?? null,
            t.notes ?? null,
            t.startMonth,
            t.endMonth ?? null,
            t.active ? 1 : 0,
            t.createdAt,
          ]
        );
      }

      for (const e of snapshot.entries) {
        await txn.runAsync(
          SqliteFinanceRepository.ENTRY_UPSERT_SQL,
          this.entryUpsertParams(e)
        );
      }

      for (const s of snapshot.cardStatements) {
        await txn.runAsync(
          `INSERT INTO card_statements (card_id, month, due_date, paid_at, calendar_event_id)
           VALUES (?, ?, ?, ?, ?)`,
          [s.cardId, s.month, s.dueDate, s.paidAt ?? null, s.calendarEventId ?? null]
        );
      }

      for (const l of snapshot.expenseLists) {
        await txn.runAsync(
          `INSERT INTO expense_lists (id, title, description, icon, color, linked_entry_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            l.id,
            l.title,
            l.description ?? null,
            l.icon,
            l.color,
            l.linkedEntryId ?? null,
            l.createdAt,
          ]
        );
      }

      for (const i of snapshot.expenseListItems) {
        await txn.runAsync(
          `INSERT INTO expense_list_items (id, list_id, title, amount_cents, quantity, checked, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [i.id, i.listId, i.title, i.amountCents, i.quantity, i.checked ? 1 : 0, i.createdAt]
        );
      }

      for (const sk of snapshot.skippedRecurring) {
        await txn.runAsync(
          `INSERT INTO skipped_recurring (recurring_id, month) VALUES (?, ?)`,
          [sk.recurringId, sk.month]
        );
      }

      for (const goal of snapshot.savingsGoals) {
        await txn.runAsync(
          `INSERT INTO savings_goals (id, title, target_cents, deadline_month, archived, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            goal.id,
            goal.title,
            goal.targetCents,
            goal.deadlineMonth ?? null,
            goal.archived ? 1 : 0,
            goal.createdAt,
          ]
        );
      }

      for (const deposit of snapshot.savingsDeposits) {
        await txn.runAsync(
          `INSERT INTO savings_deposits (id, goal_id, amount_cents, date, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            deposit.id,
            deposit.goalId,
            deposit.amountCents,
            deposit.date,
            deposit.note ?? null,
            deposit.createdAt,
          ]
        );
      }
    });
  }

  async clearAllData(): Promise<void> {
    await this.replaceAllData({
      cards: [],
      recurringTemplates: [],
      entries: [],
      cardStatements: [],
      expenseLists: [],
      expenseListItems: [],
      skippedRecurring: [],
      savingsGoals: [],
      savingsDeposits: [],
    });
  }
}
