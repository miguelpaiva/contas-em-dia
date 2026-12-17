import type React from 'react';

import type { FinanceDataBundle, FinanceRepository } from '@/storage/index';
import type {
  AppSettings,
  EntryItem,
  MonthKey,
} from '@/types/finance';
import type { CardStatementSummary } from '@/utils/financeRules';

export type FinanceStore = {
  repo: FinanceRepository;
  data: FinanceDataBundle;
  setData: React.Dispatch<React.SetStateAction<FinanceDataBundle>>;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  currentMonth: MonthKey;
  monthEntries: EntryItem[];
  cardSummaries: CardStatementSummary[];
};