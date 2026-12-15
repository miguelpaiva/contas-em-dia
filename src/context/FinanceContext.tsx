import * as Haptics from 'expo-haptics';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform, useColorScheme } from 'react-native';

import { DarkThemeColors, LightTheme, type AppTheme } from '@/constants/theme';
import {
  openGoogleCalendarLink,
  saveBillDueToDeviceCalendar,
  shareIcsEvents,
  type CalendarEventInput,
} from '@/services/calendarIntegration';
import {
  configureNotificationHandler,
  requestNotificationPermission,
  syncDueNotifications,
} from '@/services/notificationsService';
import {
  exportBackupFile,
  pickAndParseBackupFile,
} from '@/storage/backupService';
import { createId } from '@/storage/id';
import { getFinanceRepository, type FinanceDataBundle } from '@/storage/index';
import { buildSampleData } from '@/storage/sampleData';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from '@/storage/settingsStorage';
import type {
  AppSettings,
  CardStatementStatus,
  CategoryId,
  CreditCard,
  EntryItem,
  ExpenseList,
  ExpenseListItem,
  ExpenseType,
  SavingsDeposit,
  SavingsGoal,
  IncomeType,
  MonthKey,
  RecurringTemplate,
  TransactionKind,
} from '@/types/finance';
import {
  buildSafeDueDate,
  computeCardStatementMonth,
  getCurrentMonthKey,
  getTodayDateKey,
  parseDateKey,
  shiftMonthKey,
} from '@/utils/dates';
import {
  applyBillPaidWithCard,
  buildInstallmentEntries,
  buildRecurringEntryForMonth,
  clearBillCardPayment,
  computeCardStatementSummaries,
  computeMonthSummary,
  shouldMaterializeTemplateForMonth,
  type CardStatementSummary,
  type MonthSummary,
} from '@/utils/financeRules';
import { formatMonthYearLabel } from '@/utils/format';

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

interface FinanceContextValue {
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

  // Navegação de mês
  setMonth: (month: MonthKey) => void;
  shiftMonth: (delta: number) => void;
  goToCurrentMonth: () => void;

  // Lançamentos (entradas e gastos)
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

  // Agenda
  saveEntryToCalendar: (entry: EntryItem) => Promise<string>;
  openEntryInGoogleCalendar: (entry: EntryItem) => Promise<void>;
  exportMonthToIcs: () => Promise<number>;
  saveCardStatementToCalendar: (cardId: string, month: MonthKey) => Promise<string>;
  openCardStatementInGoogleCalendar: (cardId: string, month: MonthKey) => Promise<void>;

  // Cartões
  saveCard: (card: Omit<CreditCard, 'id' | 'createdAt'> & { id?: string }) => Promise<CreditCard>;
  deleteCard: (cardId: string) => Promise<void>;
  payCardStatement: (cardId: string, month: MonthKey, markAsPaid?: boolean) => Promise<void>;

  // Listas de gastos personalizadas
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

  // Preferências, Backup e Dados de Exemplo
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  enableNotificationsWithPrompt: () => Promise<boolean>;
  loadSampleData: () => Promise<void>;
  clearAllData: () => Promise<void>;
  exportBackup: () => Promise<void>;
  importBackup: () => Promise<boolean>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

const EMPTY_DATA: FinanceDataBundle = {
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

function triggerLightHaptic(): void {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

function triggerSuccessHaptic(): void {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const repoRef = useRef(getFinanceRepository());

  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [data, setData] = useState<FinanceDataBundle>(EMPTY_DATA);
  const [currentMonth, setCurrentMonth] = useState<MonthKey>(() => getCurrentMonthKey());

  const materializeMonthIfNeeded = useCallback(
    async (bundle: FinanceDataBundle, targetMonth: MonthKey): Promise<FinanceDataBundle> => {
      const toInsert: EntryItem[] = [];
      for (const tpl of bundle.recurringTemplates) {
        if (
          shouldMaterializeTemplateForMonth(
            tpl,
            targetMonth,
            bundle.entries,
            bundle.skippedRecurring
          )
        ) {
          toInsert.push(buildRecurringEntryForMonth(tpl, targetMonth));
        }
      }

      if (toInsert.length === 0) return bundle;

      await repoRef.current.upsertEntries(toInsert);
      return {
        ...bundle,
        entries: [...bundle.entries, ...toInsert],
      };
    },
    []
  );

  // Boot inicial: banco local + preferências + materialização do mês atual
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      configureNotificationHandler();
      await repoRef.current.init();
      const [loadedData, loadedSettings] = await Promise.all([
        repoRef.current.loadAll(),
        loadSettings(),
      ]);

      const initialMonth = getCurrentMonthKey();
      const hydrated = await materializeMonthIfNeeded(loadedData, initialMonth);

      if (!active) return;
      setSettings(loadedSettings);
      setData(hydrated);
      setReady(true);
    }

    bootstrap().catch((err) => {
      console.error('Erro ao inicializar Contas em Dia:', err);
      if (active) setReady(true);
    });

    return () => {
      active = false;
    };
  }, [materializeMonthIfNeeded]);

  // Sempre que mudar o mês visualizado, gera as contas mensais daquele mês se ainda não existirem
  useEffect(() => {
    if (!ready) return;
    let active = true;

    materializeMonthIfNeeded(data, currentMonth).then((next) => {
      if (!active || next === data) return;
      setData(next);
    });

    return () => {
      active = false;
    };
  }, [currentMonth, ready, data, materializeMonthIfNeeded]);

  // Reagenda notificações automaticamente quando dados ou ajustes mudam
  useEffect(() => {
    if (!ready) return;
    syncDueNotifications({
      entries: data.entries,
      cards: data.cards,
      cardStatements: data.cardStatements,
      settings,
    }).catch(() => undefined);
  }, [ready, data.entries, data.cards, data.cardStatements, settings]);

  const theme: AppTheme = useMemo(() => {
    const resolvedDark =
      settings.themeMode === 'dark' ||
      (settings.themeMode === 'system' && systemScheme === 'dark');
    return resolvedDark ? DarkThemeColors : LightTheme;
  }, [settings.themeMode, systemScheme]);

  const monthEntries = useMemo(
    () => data.entries.filter((e) => e.month === currentMonth),
    [data.entries, currentMonth]
  );

  const monthSummary = useMemo(() => computeMonthSummary(monthEntries), [monthEntries]);

  const cardSummaries = useMemo(
    () =>
      computeCardStatementSummaries({
        cards: data.cards,
        entries: data.entries,
        month: currentMonth,
        statementStatuses: data.cardStatements,
      }),
    [data.cards, data.entries, currentMonth, data.cardStatements]
  );

  const totalDataCount =
    data.entries.length + data.cards.length + data.expenseLists.length;

  const setMonth = useCallback((month: MonthKey) => {
    setCurrentMonth(month);
  }, []);

  const shiftMonth = useCallback((delta: number) => {
    setCurrentMonth((prev) => shiftMonthKey(prev, delta));
  }, []);

  const goToCurrentMonth = useCallback(() => {
    setCurrentMonth(getCurrentMonthKey());
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next).catch(() => undefined);
      return next;
    });
  }, []);

  const enableNotificationsWithPrompt = useCallback(async () => {
    const granted = await requestNotificationPermission();
    await updateSettings({ notificationsEnabled: granted });
    return granted;
  }, [updateSettings]);

  const createEntry = useCallback(
    async (input: CreateEntryInput) => {
      const nowIso = new Date().toISOString();
      const dueDateObj = parseDateKey(input.dueDate);
      const entryMonth: MonthKey = input.dueDate.slice(0, 7) as MonthKey;
      const dueDay = dueDateObj.getDate();

      // Caso 1: Compra no Cartão de Crédito (à vista ou parcelada)
      if (input.kind === 'expense' && input.expenseType === 'card' && input.cardId) {
        const card = data.cards.find((c) => c.id === input.cardId);
        if (card) {
          const firstStatementMonth = computeCardStatementMonth(
            input.dueDate,
            card.closingDay,
            card.dueDay
          );
          const count = Math.max(1, input.installments ?? 1);
          const created = buildInstallmentEntries({
            idPrefix: createId('cardexp'),
            firstStatementMonth,
            title: input.title.trim(),
            totalAmountCents: input.amountCents,
            installmentCount: count,
            card,
            category: input.category,
            notes: input.notes?.trim(),
            alreadyPaidFirstOnly: input.isPaid,
            createdAt: nowIso,
          });

          await repoRef.current.upsertEntries(created);
          setData((prev) => ({
            ...prev,
            entries: [...prev.entries, ...created],
          }));
          triggerSuccessHaptic();
          return { createdEntries: created };
        }
      }

      const payWithCard =
        input.kind === 'expense' &&
        input.isPaid &&
        Boolean(input.paidWithCardId) &&
        input.expenseType !== 'card';
      const payCard = payWithCard
        ? data.cards.find((c) => c.id === input.paidWithCardId)
        : undefined;

      // Caso 2: Lançamento mensal recorrente (Salário, Aluguel, Luz, Água...)
      if (input.isMonthly) {
        const templateId = createId('tpl');
        const template: RecurringTemplate = {
          id: templateId,
          kind: input.kind,
          title: input.title.trim(),
          amountCents: input.amountCents,
          category: input.category,
          incomeType: input.incomeType ?? null,
          expenseType: input.expenseType ?? null,
          dueDay,
          cardId: input.cardId ?? null,
          notes: input.notes?.trim() || null,
          startMonth: entryMonth,
          active: true,
          createdAt: nowIso,
        };

        let entry: EntryItem = {
          ...buildRecurringEntryForMonth(template, entryMonth, nowIso),
          isPaid: input.isPaid,
          paidAt: input.isPaid ? nowIso : null,
        };

        let cardEntries: EntryItem[] = [];
        if (payCard) {
          const applied = applyBillPaidWithCard({
            bill: entry,
            card: payCard,
            installments: input.paidWithCardInstallments ?? 1,
            purchaseDate: getTodayDateKey(),
            createdAt: nowIso,
            idPrefix: createId('billcard'),
          });
          entry = applied.bill;
          cardEntries = applied.cardEntries;
        }

        let calendarMessage: string | undefined;
        if (input.addToCalendar && input.kind === 'expense' && !input.isPaid) {
          try {
            const res = await saveBillDueToDeviceCalendar({
              event: {
                id: entry.id,
                title: entry.title,
                dueDate: entry.dueDate,
                amountCents: entry.amountCents,
                notes: entry.notes,
                notifyHour: settings.notifyHour,
                notifyMinute: settings.notifyMinute,
                isMonthly: true,
              },
              preferredCalendarId: settings.preferredCalendarId,
            });
            entry.calendarEventId = res.eventId;
            calendarMessage = `Salvo na agenda "${res.calendarTitle}"`;
          } catch (err) {
            calendarMessage = err instanceof Error ? err.message : 'Não foi possível salvar na agenda.';
          }
        }

        await repoRef.current.upsertRecurringTemplate(template);
        await repoRef.current.upsertEntry(entry);
        if (cardEntries.length > 0) {
          await repoRef.current.upsertEntries(cardEntries);
        }

        setData((prev) => ({
          ...prev,
          recurringTemplates: [...prev.recurringTemplates, template],
          entries: [...prev.entries, entry, ...cardEntries],
        }));

        triggerSuccessHaptic();
        return { createdEntries: [entry, ...cardEntries], calendarMessage };
      }

      // Caso 3: Lançamento único ("só dessa vez")
      let singleEntry: EntryItem = {
        id: createId('ent'),
        month: entryMonth,
        kind: input.kind,
        title: input.title.trim(),
        amountCents: input.amountCents,
        category: input.category,
        incomeType: input.incomeType ?? null,
        expenseType: input.expenseType ?? null,
        frequency: 'once',
        dueDate: input.dueDate,
        isPaid: input.isPaid,
        paidAt: input.isPaid ? nowIso : null,
        cardId: null,
        notes: input.notes?.trim() || null,
        createdAt: nowIso,
      };

      let cardEntries: EntryItem[] = [];
      if (payCard) {
        const applied = applyBillPaidWithCard({
          bill: singleEntry,
          card: payCard,
          installments: input.paidWithCardInstallments ?? 1,
          purchaseDate: getTodayDateKey(),
          createdAt: nowIso,
          idPrefix: createId('billcard'),
        });
        singleEntry = applied.bill;
        cardEntries = applied.cardEntries;
      }

      let calendarMessage: string | undefined;
      if (input.addToCalendar && input.kind === 'expense' && !input.isPaid) {
        try {
          const res = await saveBillDueToDeviceCalendar({
            event: {
              id: singleEntry.id,
              title: singleEntry.title,
              dueDate: singleEntry.dueDate,
              amountCents: singleEntry.amountCents,
              notes: singleEntry.notes,
              notifyHour: settings.notifyHour,
              notifyMinute: settings.notifyMinute,
              isMonthly: false,
            },
            preferredCalendarId: settings.preferredCalendarId,
          });
          singleEntry.calendarEventId = res.eventId;
          calendarMessage = `Salvo na agenda "${res.calendarTitle}"`;
        } catch (err) {
          calendarMessage = err instanceof Error ? err.message : 'Não foi possível salvar na agenda.';
        }
      }

      await repoRef.current.upsertEntry(singleEntry);
      if (cardEntries.length > 0) {
        await repoRef.current.upsertEntries(cardEntries);
      }
      setData((prev) => ({
        ...prev,
        entries: [...prev.entries, singleEntry, ...cardEntries],
      }));

      triggerSuccessHaptic();
      return { createdEntries: [singleEntry, ...cardEntries], calendarMessage };
    },
    [data.cards, settings.notifyHour, settings.notifyMinute, settings.preferredCalendarId]
  );

  const updateEntry = useCallback(
    async (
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
    ) => {
      const nextMonth = patch.dueDate.slice(0, 7) as MonthKey;
      const updated: EntryItem = {
        ...existing,
        title: patch.title.trim(),
        amountCents: patch.amountCents,
        category: patch.category,
        dueDate: patch.dueDate,
        month: nextMonth,
        isPaid: patch.isPaid,
        paidAt: patch.isPaid ? existing.paidAt || new Date().toISOString() : null,
        notes: patch.notes?.trim() || null,
      };

      await repoRef.current.upsertEntry(updated);

      let nextTemplates = data.recurringTemplates;
      if (patch.updateFutureRecurring && existing.recurringId) {
        const tpl = data.recurringTemplates.find((t) => t.id === existing.recurringId);
        if (tpl) {
          const updatedTpl: RecurringTemplate = {
            ...tpl,
            title: updated.title,
            amountCents: updated.amountCents,
            category: updated.category,
            dueDay: parseDateKey(updated.dueDate).getDate(),
            notes: updated.notes ?? null,
          };
          await repoRef.current.upsertRecurringTemplate(updatedTpl);
          nextTemplates = data.recurringTemplates.map((t) =>
            t.id === updatedTpl.id ? updatedTpl : t
          );
        }
      }

      setData((prev) => ({
        ...prev,
        recurringTemplates: nextTemplates,
        entries: prev.entries.map((e) => (e.id === updated.id ? updated : e)),
      }));
      triggerLightHaptic();
    },
    [data.recurringTemplates]
  );

  const togglePaid = useCallback(async (entry: EntryItem) => {
    const nextPaid = !entry.isPaid;

    // Desmarcar conta paga no cartão: remove as parcelas da fatura
    if (!nextPaid && entry.paidWithCardId) {
      const cleared = clearBillCardPayment(entry);
      await repoRef.current.deleteEntriesBySourceBillEntryId(entry.id);
      await repoRef.current.upsertEntry(cleared);
      setData((prev) => ({
        ...prev,
        entries: prev.entries
          .filter((e) => e.sourceBillEntryId !== entry.id)
          .map((e) => (e.id === entry.id ? cleared : e)),
      }));
      triggerLightHaptic();
      return;
    }

    const updated: EntryItem = {
      ...entry,
      isPaid: nextPaid,
      paidAt: nextPaid ? new Date().toISOString() : null,
      paidWithCardId: nextPaid ? entry.paidWithCardId ?? null : null,
      paidWithCardInstallments: nextPaid
        ? entry.paidWithCardInstallments ?? null
        : null,
    };
    await repoRef.current.upsertEntry(updated);
    setData((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === entry.id ? updated : e)),
    }));
    if (nextPaid) triggerSuccessHaptic();
    else triggerLightHaptic();
  }, []);

  const payEntryWithCard = useCallback(
    async (
      entry: EntryItem,
      cardId: string,
      installments: number = 1,
      purchaseDate: string = getTodayDateKey()
    ) => {
      if (entry.kind !== 'expense') {
        throw new Error('Só contas e gastos podem ser pagos no cartão.');
      }
      if (entry.cardId || entry.expenseType === 'card') {
        throw new Error('Essa anotação já é uma compra do cartão.');
      }

      const card = data.cards.find((c) => c.id === cardId);
      if (!card) {
        throw new Error('Cartão não encontrado. Cadastre um cartão primeiro.');
      }

      const nowIso = new Date().toISOString();

      // Se já tinha parcelas de um pagamento anterior no cartão, remove antes
      await repoRef.current.deleteEntriesBySourceBillEntryId(entry.id);

      const { bill, cardEntries } = applyBillPaidWithCard({
        bill: entry,
        card,
        installments,
        purchaseDate,
        createdAt: nowIso,
        idPrefix: createId('billcard'),
      });

      await repoRef.current.upsertEntry(bill);
      await repoRef.current.upsertEntries(cardEntries);

      setData((prev) => ({
        ...prev,
        entries: [
          ...prev.entries.filter(
            (e) => e.id !== entry.id && e.sourceBillEntryId !== entry.id
          ),
          bill,
          ...cardEntries,
        ],
      }));

      triggerSuccessHaptic();
      return { bill, cardEntries };
    },
    [data.cards]
  );

  const deleteEntry = useCallback(
    async (entry: EntryItem, mode: DeleteEntryMode) => {
      if (mode === 'installment_group' && entry.installmentGroupId) {
        const sourceBillId = entry.sourceBillEntryId;
        await repoRef.current.deleteEntriesByInstallmentGroup(entry.installmentGroupId);

        let clearedBill: EntryItem | null = null;
        if (sourceBillId) {
          const bill = data.entries.find((e) => e.id === sourceBillId);
          if (bill?.paidWithCardId) {
            clearedBill = clearBillCardPayment(bill);
            await repoRef.current.upsertEntry(clearedBill);
          }
        }

        setData((prev) => ({
          ...prev,
          entries: prev.entries
            .filter((e) => e.installmentGroupId !== entry.installmentGroupId)
            .map((e) =>
              clearedBill && e.id === clearedBill.id ? clearedBill : e
            ),
        }));
        triggerLightHaptic();
        return;
      }

      if (mode === 'stop_future' && entry.recurringId) {
        const tpl = data.recurringTemplates.find((t) => t.id === entry.recurringId);
        if (tpl) {
          const updatedTpl: RecurringTemplate = {
            ...tpl,
            active: false,
            endMonth: shiftMonthKey(entry.month, -1),
          };
          await repoRef.current.upsertRecurringTemplate(updatedTpl);
        }
        await repoRef.current.deleteEntriesBySourceBillEntryId(entry.id);
        await repoRef.current.deleteEntriesByRecurringAfterMonth(
          entry.recurringId,
          entry.month
        );
        setData((prev) => ({
          ...prev,
          recurringTemplates: prev.recurringTemplates.map((t) =>
            t.id === entry.recurringId
              ? { ...t, active: false, endMonth: shiftMonthKey(entry.month, -1) }
              : t
          ),
          entries: prev.entries.filter(
            (e) =>
              e.sourceBillEntryId !== entry.id &&
              !(e.recurringId === entry.recurringId && e.month >= entry.month)
          ),
        }));
        triggerLightHaptic();
        return;
      }

      // Exclusão só deste mês (e remove parcelas geradas se a conta foi paga no cartão)
      await repoRef.current.deleteEntriesBySourceBillEntryId(entry.id);
      await repoRef.current.deleteEntry(entry.id);

      // Se apagou uma parcela avulsa ligada a uma conta, limpa o vínculo na conta
      let clearedBill: EntryItem | null = null;
      if (entry.sourceBillEntryId) {
        const remaining = data.entries.filter(
          (e) =>
            e.sourceBillEntryId === entry.sourceBillEntryId && e.id !== entry.id
        );
        if (remaining.length === 0) {
          const bill = data.entries.find((e) => e.id === entry.sourceBillEntryId);
          if (bill?.paidWithCardId) {
            clearedBill = clearBillCardPayment(bill);
            await repoRef.current.upsertEntry(clearedBill);
          }
        }
      }

      if (entry.recurringId) {
        const skipped = { recurringId: entry.recurringId, month: entry.month };
        await repoRef.current.addSkippedRecurring(skipped);
        setData((prev) => ({
          ...prev,
          entries: prev.entries
            .filter((e) => e.id !== entry.id && e.sourceBillEntryId !== entry.id)
            .map((e) =>
              clearedBill && e.id === clearedBill.id ? clearedBill : e
            ),
          skippedRecurring: [...prev.skippedRecurring, skipped],
        }));
      } else {
        setData((prev) => ({
          ...prev,
          entries: prev.entries
            .filter((e) => e.id !== entry.id && e.sourceBillEntryId !== entry.id)
            .map((e) =>
              clearedBill && e.id === clearedBill.id ? clearedBill : e
            ),
        }));
      }
      triggerLightHaptic();
    },
    [data.entries, data.recurringTemplates]
  );

  const saveEntryToCalendar = useCallback(
    async (entry: EntryItem): Promise<string> => {
      const res = await saveBillDueToDeviceCalendar({
        event: {
          id: entry.id,
          title: entry.title,
          dueDate: entry.dueDate,
          amountCents: entry.amountCents,
          notes: entry.notes,
          notifyHour: settings.notifyHour,
          notifyMinute: settings.notifyMinute,
          isMonthly: entry.frequency === 'monthly',
        },
        existingEventId: entry.calendarEventId,
        preferredCalendarId: settings.preferredCalendarId,
      });

      const updated: EntryItem = { ...entry, calendarEventId: res.eventId };
      await repoRef.current.upsertEntry(updated);
      setData((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => (e.id === entry.id ? updated : e)),
      }));
      triggerSuccessHaptic();
      return res.calendarTitle;
    },
    [settings.notifyHour, settings.notifyMinute, settings.preferredCalendarId]
  );

  const openEntryInGoogleCalendar = useCallback(
    async (entry: EntryItem) => {
      await openGoogleCalendarLink({
        id: entry.id,
        title: entry.title,
        dueDate: entry.dueDate,
        amountCents: entry.amountCents,
        notes: entry.notes,
        notifyHour: settings.notifyHour,
        notifyMinute: settings.notifyMinute,
        isMonthly: entry.frequency === 'monthly',
      });
    },
    [settings.notifyHour, settings.notifyMinute]
  );

  const exportMonthToIcs = useCallback(async (): Promise<number> => {
    const events: CalendarEventInput[] = [];

    for (const entry of monthEntries) {
      if (entry.kind === 'expense' && !entry.isPaid && !entry.cardId) {
        events.push({
          id: entry.id,
          title: entry.title,
          dueDate: entry.dueDate,
          amountCents: entry.amountCents,
          notes: entry.notes,
          notifyHour: settings.notifyHour,
          notifyMinute: settings.notifyMinute,
          isMonthly: entry.frequency === 'monthly',
        });
      }
    }

    for (const s of cardSummaries) {
      if (s.unpaidCents > 0 && !s.isPaid) {
        events.push({
          id: `fatura_${s.card.id}_${s.month}`,
          title: `Fatura ${s.card.name}`,
          dueDate: s.dueDate,
          amountCents: s.unpaidCents,
          notes: `${s.items.length} compra(s) no cartão ${s.card.name}`,
          notifyHour: settings.notifyHour,
          notifyMinute: settings.notifyMinute,
          isMonthly: false,
        });
      }
    }

    if (events.length === 0) {
      return 0;
    }

    await shareIcsEvents(events, `contas-em-dia-${currentMonth}.ics`);
    return events.length;
  }, [
    monthEntries,
    cardSummaries,
    currentMonth,
    settings.notifyHour,
    settings.notifyMinute,
  ]);

  const saveCardStatementToCalendar = useCallback(
    async (cardId: string, month: MonthKey): Promise<string> => {
      const summary = cardSummaries.find((s) => s.card.id === cardId && s.month === month);
      const card = data.cards.find((c) => c.id === cardId);
      if (!card) throw new Error('Cartão não encontrado.');

      const dueDate = summary?.dueDate ?? buildSafeDueDate(month, card.dueDay);
      const amountCents = summary?.unpaidCents ?? summary?.totalCents ?? 0;
      const existing = data.cardStatements.find(
        (s) => s.cardId === cardId && s.month === month
      );

      const res = await saveBillDueToDeviceCalendar({
        event: {
          id: `fatura_${cardId}_${month}`,
          title: `Fatura ${card.name}`,
          dueDate,
          amountCents,
          notes: `Vencimento da fatura do cartão ${card.name} (${formatMonthYearLabel(month)})`,
          notifyHour: settings.notifyHour,
          notifyMinute: settings.notifyMinute,
          isMonthly: false,
        },
        existingEventId: existing?.calendarEventId,
        preferredCalendarId: settings.preferredCalendarId,
      });

      const nextStatus: CardStatementStatus = {
        cardId,
        month,
        dueDate,
        paidAt: existing?.paidAt ?? null,
        calendarEventId: res.eventId,
      };
      await repoRef.current.upsertCardStatement(nextStatus);

      setData((prev) => {
        const idx = prev.cardStatements.findIndex(
          (s) => s.cardId === cardId && s.month === month
        );
        const list = [...prev.cardStatements];
        if (idx >= 0) list[idx] = nextStatus;
        else list.push(nextStatus);
        return { ...prev, cardStatements: list };
      });

      triggerSuccessHaptic();
      return res.calendarTitle;
    },
    [
      cardSummaries,
      data.cards,
      data.cardStatements,
      settings.notifyHour,
      settings.notifyMinute,
      settings.preferredCalendarId,
    ]
  );

  const openCardStatementInGoogleCalendar = useCallback(
    async (cardId: string, month: MonthKey) => {
      const summary = cardSummaries.find((s) => s.card.id === cardId && s.month === month);
      const card = data.cards.find((c) => c.id === cardId);
      if (!card) return;

      await openGoogleCalendarLink({
        id: `fatura_${cardId}_${month}`,
        title: `Fatura ${card.name}`,
        dueDate: summary?.dueDate ?? buildSafeDueDate(month, card.dueDay),
        amountCents: summary?.unpaidCents ?? summary?.totalCents ?? 0,
        notes: `Vencimento do cartão ${card.name}`,
        notifyHour: settings.notifyHour,
        notifyMinute: settings.notifyMinute,
        isMonthly: false,
      });
    },
    [cardSummaries, data.cards, settings.notifyHour, settings.notifyMinute]
  );

  const saveCard = useCallback(
    async (input: Omit<CreditCard, 'id' | 'createdAt'> & { id?: string }) => {
      const existing = input.id ? data.cards.find((c) => c.id === input.id) : undefined;
      const card: CreditCard = {
        id: existing?.id ?? createId('card'),
        name: input.name.trim(),
        color: input.color,
        closingDay: input.closingDay,
        dueDay: input.dueDay,
        limitCents: input.limitCents,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };

      await repoRef.current.upsertCard(card);
      setData((prev) => {
        const idx = prev.cards.findIndex((c) => c.id === card.id);
        const nextCards = [...prev.cards];
        if (idx >= 0) nextCards[idx] = card;
        else nextCards.push(card);
        return { ...prev, cards: nextCards };
      });
      triggerSuccessHaptic();
      return card;
    },
    [data.cards]
  );

  const deleteCard = useCallback(async (cardId: string) => {
    // Remove compras/parcelas do cartão e limpa "pago no cartão" nas contas ligadas
    const relatedEntries = data.entries.filter((e) => e.cardId === cardId);
    const billIdsToClear = new Set(
      relatedEntries
        .map((e) => e.sourceBillEntryId)
        .filter((id): id is string => Boolean(id))
    );
    for (const e of data.entries) {
      if (e.paidWithCardId === cardId) billIdsToClear.add(e.id);
    }

    const clearedBills: EntryItem[] = [];
    for (const billId of billIdsToClear) {
      const bill = data.entries.find((e) => e.id === billId);
      if (bill) {
        const cleared = clearBillCardPayment(bill);
        clearedBills.push(cleared);
        await repoRef.current.upsertEntry(cleared);
      }
    }

    for (const e of relatedEntries) {
      await repoRef.current.deleteEntry(e.id);
    }
    await repoRef.current.deleteCard(cardId);

    const removedIds = new Set(relatedEntries.map((e) => e.id));
    const clearedById = new Map(clearedBills.map((b) => [b.id, b]));

    setData((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => c.id !== cardId),
      cardStatements: prev.cardStatements.filter((s) => s.cardId !== cardId),
      entries: prev.entries
        .filter((e) => !removedIds.has(e.id))
        .map((e) => clearedById.get(e.id) ?? e),
    }));
    triggerLightHaptic();
  }, [data.entries]);

  const payCardStatement = useCallback(
    async (cardId: string, month: MonthKey, markAsPaid: boolean = true) => {
      const card = data.cards.find((c) => c.id === cardId);
      if (!card) return;
      const nowIso = new Date().toISOString();
      const dueDate = buildSafeDueDate(month, card.dueDay);

      const affectedEntries = data.entries
        .filter((e) => e.cardId === cardId && e.month === month)
        .map((e) => ({
          ...e,
          isPaid: markAsPaid,
          paidAt: markAsPaid ? e.paidAt || nowIso : null,
        }));

      await repoRef.current.upsertEntries(affectedEntries);

      const existingStatement = data.cardStatements.find(
        (s) => s.cardId === cardId && s.month === month
      );
      const nextStatement: CardStatementStatus = {
        cardId,
        month,
        dueDate,
        paidAt: markAsPaid ? nowIso : null,
        calendarEventId: existingStatement?.calendarEventId ?? null,
      };
      await repoRef.current.upsertCardStatement(nextStatement);

      setData((prev) => {
        const updatedIds = new Map(affectedEntries.map((e) => [e.id, e]));
        const nextEntries = prev.entries.map((e) => updatedIds.get(e.id) ?? e);
        const idx = prev.cardStatements.findIndex(
          (s) => s.cardId === cardId && s.month === month
        );
        const nextStatements = [...prev.cardStatements];
        if (idx >= 0) nextStatements[idx] = nextStatement;
        else nextStatements.push(nextStatement);

        return {
          ...prev,
          entries: nextEntries,
          cardStatements: nextStatements,
        };
      });

      if (markAsPaid) triggerSuccessHaptic();
      else triggerLightHaptic();
    },
    [data.cards, data.entries, data.cardStatements]
  );

  const createExpenseList = useCallback(
    async (input: {
      title: string;
      description?: string;
      icon: string;
      color: string;
    }) => {
      const list: ExpenseList = {
        id: createId('list'),
        title: input.title.trim(),
        description: input.description?.trim() || null,
        icon: input.icon,
        color: input.color,
        linkedEntryId: null,
        createdAt: new Date().toISOString(),
      };
      await repoRef.current.upsertExpenseList(list);
      setData((prev) => ({
        ...prev,
        expenseLists: [list, ...prev.expenseLists],
      }));
      triggerSuccessHaptic();
      return list;
    },
    []
  );

  const deleteExpenseList = useCallback(async (listId: string) => {
    await repoRef.current.deleteExpenseList(listId);
    setData((prev) => ({
      ...prev,
      expenseLists: prev.expenseLists.filter((l) => l.id !== listId),
      expenseListItems: prev.expenseListItems.filter((i) => i.listId !== listId),
    }));
    triggerLightHaptic();
  }, []);

  const addOrUpdateListItem = useCallback(
    async (input: {
      id?: string;
      listId: string;
      title: string;
      amountCents: number;
      quantity?: number;
      checked?: boolean;
    }) => {
      const existing = input.id
        ? data.expenseListItems.find((i) => i.id === input.id)
        : undefined;
      const item: ExpenseListItem = {
        id: existing?.id ?? createId('li'),
        listId: input.listId,
        title: input.title.trim(),
        amountCents: input.amountCents,
        quantity: Math.max(1, input.quantity ?? existing?.quantity ?? 1),
        checked: input.checked ?? existing?.checked ?? false,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };
      await repoRef.current.upsertExpenseListItem(item);
      setData((prev) => {
        const idx = prev.expenseListItems.findIndex((i) => i.id === item.id);
        const nextItems = [...prev.expenseListItems];
        if (idx >= 0) nextItems[idx] = item;
        else nextItems.push(item);
        return { ...prev, expenseListItems: nextItems };
      });
      triggerLightHaptic();
    },
    [data.expenseListItems]
  );

  const toggleListItem = useCallback(async (item: ExpenseListItem) => {
    const updated: ExpenseListItem = { ...item, checked: !item.checked };
    await repoRef.current.upsertExpenseListItem(updated);
    setData((prev) => ({
      ...prev,
      expenseListItems: prev.expenseListItems.map((i) =>
        i.id === item.id ? updated : i
      ),
    }));
    triggerLightHaptic();
  }, []);

  const deleteListItem = useCallback(async (itemId: string) => {
    await repoRef.current.deleteExpenseListItem(itemId);
    setData((prev) => ({
      ...prev,
      expenseListItems: prev.expenseListItems.filter((i) => i.id !== itemId),
    }));
  }, []);

  const launchListIntoMonthExpenses = useCallback(
    async (listId: string, onlyChecked: boolean): Promise<EntryItem> => {
      const list = data.expenseLists.find((l) => l.id === listId);
      if (!list) throw new Error('Lista não encontrada.');

      const items = data.expenseListItems.filter((i) => i.listId === listId);
      const selected = onlyChecked ? items.filter((i) => i.checked) : items;
      const totalCents = selected.reduce(
        (acc, i) => acc + i.amountCents * Math.max(1, i.quantity),
        0
      );

      if (totalCents <= 0) {
        throw new Error('Coloque o valor de pelo menos um item antes de lançar no mês.');
      }

      const today = new Date();
      const dueDate = buildSafeDueDate(currentMonth, today.getDate());
      const nowIso = today.toISOString();

      const entry: EntryItem = {
        id: createId('ent'),
        month: currentMonth,
        kind: 'expense',
        title: `Lista: ${list.title}`,
        amountCents: totalCents,
        category: list.icon === 'cart' ? 'mercado' : list.icon === 'medkit' ? 'saude' : 'outros',
        expenseType: 'single',
        frequency: 'once',
        dueDate,
        isPaid: true,
        paidAt: nowIso,
        notes: `${selected.length} item(ns) da lista "${list.title}"`,
        createdAt: nowIso,
      };

      const updatedList: ExpenseList = { ...list, linkedEntryId: entry.id };
      await repoRef.current.upsertEntry(entry);
      await repoRef.current.upsertExpenseList(updatedList);

      setData((prev) => ({
        ...prev,
        entries: [...prev.entries, entry],
        expenseLists: prev.expenseLists.map((l) =>
          l.id === list.id ? updatedList : l
        ),
      }));
      triggerSuccessHaptic();
      return entry;
    },
    [data.expenseLists, data.expenseListItems, currentMonth]
  );

  const saveSavingsGoal = useCallback(
    async (input: {
      id?: string;
      title: string;
      targetCents: number;
      deadlineMonth?: MonthKey | null;
      archived?: boolean;
    }) => {
      const existing = input.id
        ? data.savingsGoals.find((g) => g.id === input.id)
        : undefined;
      const goal: SavingsGoal = {
        id: existing?.id ?? createId('goal'),
        title: input.title.trim(),
        targetCents: input.targetCents,
        deadlineMonth: input.deadlineMonth ?? null,
        archived: input.archived ?? existing?.archived ?? false,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };
      await repoRef.current.upsertSavingsGoal(goal);
      setData((prev) => {
        const idx = prev.savingsGoals.findIndex((g) => g.id === goal.id);
        const next = [...prev.savingsGoals];
        if (idx >= 0) next[idx] = goal;
        else next.push(goal);
        return { ...prev, savingsGoals: next };
      });
      triggerSuccessHaptic();
      return goal;
    },
    [data.savingsGoals]
  );

  const deleteSavingsGoal = useCallback(async (goalId: string) => {
    await repoRef.current.deleteSavingsGoal(goalId);
    setData((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.filter((g) => g.id !== goalId),
      savingsDeposits: prev.savingsDeposits.filter((d) => d.goalId !== goalId),
    }));
    triggerLightHaptic();
  }, []);

  const addSavingsDeposit = useCallback(
    async (input: {
      goalId: string;
      amountCents: number;
      date?: string;
      note?: string;
    }) => {
      const deposit: SavingsDeposit = {
        id: createId('dep'),
        goalId: input.goalId,
        amountCents: input.amountCents,
        date: input.date ?? getTodayDateKey(),
        note: input.note?.trim() || null,
        createdAt: new Date().toISOString(),
      };
      await repoRef.current.upsertSavingsDeposit(deposit);
      setData((prev) => ({
        ...prev,
        savingsDeposits: [deposit, ...prev.savingsDeposits],
      }));
      triggerSuccessHaptic();
      return deposit;
    },
    []
  );

  const deleteSavingsDeposit = useCallback(async (depositId: string) => {
    await repoRef.current.deleteSavingsDeposit(depositId);
    setData((prev) => ({
      ...prev,
      savingsDeposits: prev.savingsDeposits.filter((d) => d.id !== depositId),
    }));
    triggerLightHaptic();
  }, []);

  const loadSampleData = useCallback(async () => {
    const sample = buildSampleData();
    await repoRef.current.replaceAllData(sample);
    setData(sample);
    setCurrentMonth(getCurrentMonthKey());
    await updateSettings({ onboardingCompleted: true });
    triggerSuccessHaptic();
  }, [updateSettings]);

  const clearAllData = useCallback(async () => {
    await repoRef.current.clearAllData();
    setData(EMPTY_DATA);
    triggerLightHaptic();
  }, []);

  const exportBackup = useCallback(async () => {
    await exportBackupFile(data, settings);
    triggerSuccessHaptic();
  }, [data, settings]);

  const importBackup = useCallback(async () => {
    const parsed = await pickAndParseBackupFile();
    if (!parsed) return false;

    const bundle: FinanceDataBundle = {
      cards: parsed.cards,
      recurringTemplates: parsed.recurringTemplates,
      entries: parsed.entries,
      cardStatements: parsed.cardStatements,
      expenseLists: parsed.expenseLists,
      expenseListItems: parsed.expenseListItems,
      skippedRecurring: parsed.skippedRecurring,
      savingsGoals: parsed.savingsGoals,
      savingsDeposits: parsed.savingsDeposits,
    };

    await repoRef.current.replaceAllData(bundle);
    setData(bundle);

    if (parsed.settings) {
      await updateSettings(parsed.settings);
    }
    triggerSuccessHaptic();
    return true;
  }, [updateSettings]);

  const value: FinanceContextValue = useMemo(
    () => ({
      ready,
      theme,
      settings,
      currentMonth,
      monthLabel: formatMonthYearLabel(currentMonth),
      cards: data.cards,
      recurringTemplates: data.recurringTemplates,
      allEntries: data.entries,
      monthEntries,
      monthSummary,
      cardStatements: data.cardStatements,
      cardSummaries,
      expenseLists: data.expenseLists,
      expenseListItems: data.expenseListItems,
      savingsGoals: data.savingsGoals,
      savingsDeposits: data.savingsDeposits,
      totalDataCount,
      setMonth,
      shiftMonth,
      goToCurrentMonth,
      createEntry,
      updateEntry,
      togglePaid,
      payEntryWithCard,
      deleteEntry,
      saveEntryToCalendar,
      openEntryInGoogleCalendar,
      exportMonthToIcs,
      saveCardStatementToCalendar,
      openCardStatementInGoogleCalendar,
      saveCard,
      deleteCard,
      payCardStatement,
      createExpenseList,
      deleteExpenseList,
      addOrUpdateListItem,
      toggleListItem,
      deleteListItem,
      launchListIntoMonthExpenses,
      saveSavingsGoal,
      deleteSavingsGoal,
      addSavingsDeposit,
      deleteSavingsDeposit,
      updateSettings,
      enableNotificationsWithPrompt,
      loadSampleData,
      clearAllData,
      exportBackup,
      importBackup,
    }),
    [
      ready,
      theme,
      settings,
      currentMonth,
      data,
      monthEntries,
      monthSummary,
      cardSummaries,
      totalDataCount,
      setMonth,
      shiftMonth,
      goToCurrentMonth,
      createEntry,
      updateEntry,
      togglePaid,
      payEntryWithCard,
      deleteEntry,
      saveEntryToCalendar,
      openEntryInGoogleCalendar,
      exportMonthToIcs,
      saveCardStatementToCalendar,
      openCardStatementInGoogleCalendar,
      saveCard,
      deleteCard,
      payCardStatement,
      createExpenseList,
      deleteExpenseList,
      addOrUpdateListItem,
      toggleListItem,
      deleteListItem,
      launchListIntoMonthExpenses,
      saveSavingsGoal,
      deleteSavingsGoal,
      addSavingsDeposit,
      deleteSavingsDeposit,
      updateSettings,
      enableNotificationsWithPrompt,
      loadSampleData,
      clearAllData,
      exportBackup,
      importBackup,
    ]
  );

  return (
    <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
  );
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance must be used inside FinanceProvider');
  }
  return ctx;
}
