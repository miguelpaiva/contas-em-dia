import { useCallback } from 'react';

import { createId } from '@/storage/id';
import type { MonthKey, SavingsDeposit, SavingsGoal } from '@/types/finance';
import { getTodayDateKey } from '@/utils/dates';

import { triggerLightHaptic, triggerSuccessHaptic } from './haptics';
import type { FinanceStore } from './store';

export function useSavingsActions({ repo, data, setData }: FinanceStore) {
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
      await repo.upsertSavingsGoal(goal);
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
    [data.savingsGoals, repo, setData]
  );

  const deleteSavingsGoal = useCallback(
    async (goalId: string) => {
      await repo.deleteSavingsGoal(goalId);
      setData((prev) => ({
        ...prev,
        savingsGoals: prev.savingsGoals.filter((g) => g.id !== goalId),
        savingsDeposits: prev.savingsDeposits.filter((d) => d.goalId !== goalId),
      }));
      triggerLightHaptic();
    },
    [repo, setData]
  );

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
      await repo.upsertSavingsDeposit(deposit);
      setData((prev) => ({
        ...prev,
        savingsDeposits: [deposit, ...prev.savingsDeposits],
      }));
      triggerSuccessHaptic();
      return deposit;
    },
    [repo, setData]
  );

  const deleteSavingsDeposit = useCallback(
    async (depositId: string) => {
      await repo.deleteSavingsDeposit(depositId);
      setData((prev) => ({
        ...prev,
        savingsDeposits: prev.savingsDeposits.filter((d) => d.id !== depositId),
      }));
      triggerLightHaptic();
    },
    [repo, setData]
  );

  return {
    saveSavingsGoal,
    deleteSavingsGoal,
    addSavingsDeposit,
    deleteSavingsDeposit,
  };
}