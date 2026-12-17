import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { DarkThemeColors, LightTheme, type AppTheme } from '@/constants/theme';
import {
  configureNotificationHandler,
  requestNotificationPermission,
  syncDueNotifications,
} from '@/services/notificationsService';
import {
  fetchCloudBackupMeta,
  pullBackupFromCloud,
  pushBackupToCloud,
} from '@/services/cloudSync';
import {
  decryptBackupSnapshot,
  exportBackupFile,
  pickBackupFile,
} from '@/storage/backupService';
import { buildBackupSnapshot } from '@/storage/backupSnapshot';
import type { EncryptedBackupFile } from '@/storage/encryptedBackup';
import { getFinanceRepository, type FinanceDataBundle } from '@/storage/index';
import { buildSampleData } from '@/storage/sampleData';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from '@/storage/settingsStorage';
import type { AppBackupSnapshot, AppSettings, MonthKey } from '@/types/finance';
import {
  getCurrentMonthKey,
  shiftMonthKey,
} from '@/utils/dates';
import {
  buildRecurringEntryForMonth,
  computeCardStatementSummaries,
  computeMonthSummary,
  shouldMaterializeTemplateForMonth,
} from '@/utils/financeRules';
import { formatMonthYearLabel } from '@/utils/format';

import { EMPTY_DATA } from './finance/emptyData';
import type { FinanceStore } from './finance/store';
import type { FinanceContextValue } from './finance/types';
import { useCalendarActions } from './finance/useCalendarActions';
import { useCardActions } from './finance/useCardActions';
import { useEntryActions } from './finance/useEntryActions';
import { useListActions } from './finance/useListActions';
import { useSavingsActions } from './finance/useSavingsActions';
import { triggerLightHaptic, triggerSuccessHaptic } from './finance/haptics';

export type { CreateEntryInput, DeleteEntryMode } from './finance/types';

const FinanceContext = createContext<FinanceContextValue | null>(null);

function snapshotToBundle(snapshot: AppBackupSnapshot): FinanceDataBundle {
  return {
    cards: snapshot.cards,
    recurringTemplates: snapshot.recurringTemplates,
    entries: snapshot.entries,
    cardStatements: snapshot.cardStatements,
    expenseLists: snapshot.expenseLists,
    expenseListItems: snapshot.expenseListItems,
    skippedRecurring: snapshot.skippedRecurring,
    savingsGoals: snapshot.savingsGoals,
    savingsDeposits: snapshot.savingsDeposits,
  };
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const { user } = useAuth();
  const repoRef = useRef(getFinanceRepository());
  const repo = repoRef.current;

  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [data, setData] = useState<FinanceDataBundle>(EMPTY_DATA);
  const [currentMonth, setCurrentMonth] = useState<MonthKey>(() => getCurrentMonthKey());
  const [cloudBackupUpdatedAt, setCloudBackupUpdatedAt] = useState<string | null>(null);

  const materializeMonthIfNeeded = useCallback(
    async (bundle: FinanceDataBundle, targetMonth: MonthKey): Promise<FinanceDataBundle> => {
      const toInsert = [];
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

      await repo.upsertEntries(toInsert);
      return {
        ...bundle,
        entries: [...bundle.entries, ...toInsert],
      };
    },
    [repo]
  );

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      configureNotificationHandler();
      await repo.init();
      const [loadedData, loadedSettings] = await Promise.all([
        repo.loadAll(),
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
  }, [materializeMonthIfNeeded, repo]);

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

  const store = useMemo<FinanceStore>(
    () => ({
      repo,
      data,
      setData,
      settings,
      updateSettings,
      currentMonth,
      monthEntries,
      cardSummaries,
    }),
    [
      repo,
      data,
      settings,
      updateSettings,
      currentMonth,
      monthEntries,
      cardSummaries,
    ]
  );

  const entryActions = useEntryActions(store);
  const calendarActions = useCalendarActions(store);
  const cardActions = useCardActions(store);
  const listActions = useListActions(store);
  const savingsActions = useSavingsActions(store);

  const applySnapshot = useCallback(
    async (snapshot: AppBackupSnapshot) => {
      const bundle = snapshotToBundle(snapshot);
      await repo.replaceAllData(bundle);
      setData(bundle);
      if (snapshot.settings) {
        await updateSettings(snapshot.settings);
      }
    },
    [repo, updateSettings]
  );

  const loadSampleData = useCallback(async () => {
    const sample = buildSampleData();
    await repo.replaceAllData(sample);
    setData(sample);
    setCurrentMonth(getCurrentMonthKey());
    await updateSettings({ onboardingCompleted: true });
    triggerSuccessHaptic();
  }, [repo, updateSettings]);

  const clearAllData = useCallback(async () => {
    await repo.clearAllData();
    setData(EMPTY_DATA);
    triggerLightHaptic();
  }, [repo]);

  const exportBackup = useCallback(
    async (options?: { password?: string }) => {
      await exportBackupFile(data, settings, options);
      triggerSuccessHaptic();
    },
    [data, settings]
  );

  const importBackup = useCallback(
    async (password?: string, encryptedFile?: EncryptedBackupFile) => {
      let parsed: AppBackupSnapshot | null = null;

      if (encryptedFile) {
        if (!password?.trim()) {
          throw new Error('BACKUP_NEEDS_PASSWORD');
        }
        parsed = await decryptBackupSnapshot(encryptedFile, password);
      } else {
        const picked = await pickBackupFile();
        if (!picked) return false;
        if (picked.kind === 'encrypted') {
          if (!password?.trim()) {
            const err = new Error('BACKUP_NEEDS_PASSWORD') as Error & {
              encryptedFile?: EncryptedBackupFile;
            };
            err.encryptedFile = picked.file;
            throw err;
          }
          parsed = await decryptBackupSnapshot(picked.file, password);
        } else {
          parsed = picked.snapshot;
        }
      }

      await applySnapshot(parsed);
      triggerSuccessHaptic();
      return true;
    },
    [applySnapshot]
  );

  const requireUserId = useCallback(() => {
    if (!user?.id) {
      throw new Error('Entre na sua conta para usar a nuvem.');
    }
    return user.id;
  }, [user?.id]);

  const pushToCloud = useCallback(async () => {
    const userId = requireUserId();
    const snapshot = buildBackupSnapshot(data, settings);
    const updatedAt = await pushBackupToCloud(userId, snapshot);
    setCloudBackupUpdatedAt(updatedAt);
    return updatedAt;
  }, [data, requireUserId, settings]);

  const pullFromCloud = useCallback(async () => {
    const userId = requireUserId();
    const snapshot = await pullBackupFromCloud(userId);
    if (!snapshot) return false;
    await applySnapshot(snapshot);
    const meta = await fetchCloudBackupMeta(userId);
    setCloudBackupUpdatedAt(meta.updatedAt);
    return true;
  }, [applySnapshot, requireUserId]);

  const refreshCloudMeta = useCallback(async () => {
    if (!user?.id) {
      setCloudBackupUpdatedAt(null);
      return;
    }
    const meta = await fetchCloudBackupMeta(user.id);
    setCloudBackupUpdatedAt(meta.updatedAt);
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setCloudBackupUpdatedAt(null);
      return;
    }
    refreshCloudMeta().catch(() => undefined);
  }, [user?.id, refreshCloudMeta]);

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
      ...entryActions,
      ...calendarActions,
      ...cardActions,
      ...listActions,
      ...savingsActions,
      updateSettings,
      enableNotificationsWithPrompt,
      loadSampleData,
      clearAllData,
      exportBackup,
      importBackup,
      pushToCloud,
      pullFromCloud,
      applySnapshot,
      cloudBackupUpdatedAt,
      refreshCloudMeta,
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
      entryActions,
      calendarActions,
      cardActions,
      listActions,
      savingsActions,
      updateSettings,
      enableNotificationsWithPrompt,
      loadSampleData,
      clearAllData,
      exportBackup,
      importBackup,
      pushToCloud,
      pullFromCloud,
      applySnapshot,
      cloudBackupUpdatedAt,
      refreshCloudMeta,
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