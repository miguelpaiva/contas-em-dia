import { CATEGORIES } from '@/constants/categories';
import type { CategoryId, EntryItem, SavingsDeposit } from '@/types/finance';
import { formatCurrencyCents } from '@/utils/format';

/** Fração das entradas sugerida para separar, quando a sobra do mês permite. */
export const SAVINGS_SUGGESTION_RATE = 0.1;

export function suggestMonthlySavingsCents(
  incomeTotalCents: number,
  balanceProjectedCents: number
): number {
  if (incomeTotalCents <= 0 || balanceProjectedCents <= 0) return 0;
  const tenPercent = Math.round(incomeTotalCents * SAVINGS_SUGGESTION_RATE);
  return Math.min(tenPercent, balanceProjectedCents);
}

export function savedCentsForGoal(deposits: SavingsDeposit[], goalId: string): number {
  return deposits
    .filter((deposit) => deposit.goalId === goalId)
    .reduce((total, deposit) => total + deposit.amountCents, 0);
}

export function monthsToReachGoal(
  remainingCents: number,
  monthlyCents: number
): number | null {
  if (remainingCents <= 0) return 0;
  if (monthlyCents <= 0) return null;
  return Math.ceil(remainingCents / monthlyCents);
}

export interface YieldProjection {
  months: number;
  stillCents: number;
  withRateCents: number;
  gainCents: number;
}

/**
 * Estimativa de juros compostos. Não desconta imposto e não replica um produto
 * de banco: a taxa ao mês sai da taxa ao ano informada.
 */
export function projectSavingsYield(input: {
  alreadySavedCents: number;
  monthlyDepositCents: number;
  annualRatePercent: number;
  months?: number;
}): YieldProjection {
  const months = input.months ?? 12;
  const principal = Math.max(0, Math.round(input.alreadySavedCents));
  const monthly = Math.max(0, Math.round(input.monthlyDepositCents));
  const stillCents = principal + monthly * months;

  const annual = input.annualRatePercent;
  if (!Number.isFinite(annual) || annual <= 0 || months <= 0) {
    return { months, stillCents, withRateCents: stillCents, gainCents: 0 };
  }

  const monthlyRate = (1 + annual / 100) ** (1 / 12) - 1;
  const grownPrincipal = principal * (1 + monthlyRate) ** months;
  const grownDeposits =
    monthlyRate === 0
      ? monthly * months
      : (monthly * ((1 + monthlyRate) ** months - 1)) / monthlyRate;
  const withRateCents = Math.round(grownPrincipal + grownDeposits);

  return {
    months,
    stillCents,
    withRateCents,
    gainCents: withRateCents - stillCents,
  };
}

export interface CategorySpend {
  category: CategoryId;
  label: string;
  amountCents: number;
}

/** Maiores gastos do mês, sem contar de novo o que já foi para a fatura do cartão. */
export function topExpenseCategories(entries: EntryItem[], limit = 3): CategorySpend[] {
  const totals = new Map<CategoryId, number>();
  for (const item of entries) {
    if (item.kind !== 'expense' || item.paidWithCardId) continue;
    totals.set(item.category, (totals.get(item.category) ?? 0) + item.amountCents);
  }

  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([category, amountCents]) => ({
      category,
      label: CATEGORIES[category]?.label ?? category,
      amountCents,
    }));
}

export interface SavingsTipInput {
  incomeCents: number;
  balanceProjectedCents: number;
  suggestedCents: number;
  goalTitle: string | null;
  savedCents: number;
  targetCents: number;
}

export function buildLocalSavingsMessage(input: SavingsTipInput): string {
  if (input.balanceProjectedCents <= 0) {
    return 'Este mês a previsão não sobra dinheiro. Quite o que está apertado antes de separar alguma coisa.';
  }

  const suggested = formatCurrencyCents(input.suggestedCents);
  const balance = formatCurrencyCents(input.balanceProjectedCents);

  if (!input.goalTitle || input.targetCents <= 0) {
    return `Este mês sobram ${balance}. Dá para separar ${suggested} e começar uma reserva.`;
  }

  const remaining = Math.max(0, input.targetCents - input.savedCents);
  if (remaining <= 0) {
    return `A meta ${input.goalTitle} já chegou no valor. Se quiser, crie outra.`;
  }

  const months = monthsToReachGoal(remaining, input.suggestedCents);
  const pace =
    months === null
      ? ''
      : ` Nesse ritmo, faltam ${months} ${months === 1 ? 'mês' : 'meses'}.`;

  return `Este mês sobram ${balance}. Separar ${suggested} deixa a meta ${input.goalTitle} mais perto: já tem ${formatCurrencyCents(input.savedCents)} de ${formatCurrencyCents(input.targetCents)}.${pace}`;
}

export interface CoachFacts extends SavingsTipInput {
  topCategories: { label: string; amountCents: number }[];
  selicAnnualPercent: number | null;
}

/** Texto enviado ao modelo: só totais, sem título de conta nem observação. */
export function buildCoachUserContent(facts: CoachFacts): string {
  const payload = {
    entradas: formatCurrencyCents(facts.incomeCents),
    sobraPrevista: formatCurrencyCents(facts.balanceProjectedCents),
    sugeridoSeparar: formatCurrencyCents(facts.suggestedCents),
    maioresGastos: facts.topCategories.slice(0, 3).map((category) => ({
      nome: category.label,
      valor: formatCurrencyCents(category.amountCents),
    })),
    meta: facts.goalTitle,
    jaGuardado: formatCurrencyCents(facts.savedCents),
    alvo: formatCurrencyCents(facts.targetCents),
    selicAoAno:
      facts.selicAnnualPercent === null
        ? null
        : `${facts.selicAnnualPercent.toFixed(2).replace('.', ',')}%`,
  };
  return JSON.stringify(payload);
}

export function parseSelicPayload(
  json: unknown
): { annualPercent: number; referenceDate: string } | null {
  if (!Array.isArray(json) || json.length === 0) return null;
  const row = json[0];
  if (!row || typeof row !== 'object') return null;
  const record = row as { valor?: unknown; data?: unknown };
  const annualPercent = Number(String(record.valor ?? '').replace(',', '.'));
  const referenceDate = String(record.data ?? '');
  if (!Number.isFinite(annualPercent) || annualPercent < 0 || !referenceDate) return null;
  return { annualPercent, referenceDate };
}

export function parseOpenRouterMessage(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null;
  const choices = (json as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0];
  if (!first || typeof first !== 'object') return null;
  const content = (first as { message?: { content?: unknown } }).message?.content;
  if (typeof content !== 'string') return null;
  const trimmed = content.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function openRouterErrorMessage(status: number): string {
  if (status === 401) {
    return 'A chave não foi aceita. Confira em Ajustes, na área Avançado.';
  }
  if (status === 404) {
    return 'Esse modelo não foi encontrado. Troque o identificador em Ajustes.';
  }
  if (status === 429) {
    return 'A cota deste modelo acabou por agora. Tente de novo mais tarde ou troque o modelo.';
  }
  return 'Não deu para falar com a OpenRouter agora.';
}
