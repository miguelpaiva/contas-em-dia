import type { MonthKey } from '@/types/finance';

import { parseDateKey, parseMonthKey } from './dates';

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const MONTH_SHORT_PT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

export function formatCurrencyCents(cents: number): string {
  const isNegative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const reais = Math.floor(abs / 100);
  const centavos = String(abs % 100).padStart(2, '0');
  const reaisFormatted = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${isNegative ? '-' : ''}R$ ${reaisFormatted},${centavos}`;
}

export function formatCentsForInput(cents: number): string {
  const abs = Math.max(0, Math.round(cents));
  const reais = Math.floor(abs / 100);
  const centavos = String(abs % 100).padStart(2, '0');
  return `${reais},${centavos}`;
}

/**
 * Converte entradas digitadas por usuários comuns ("150", "150,5", "1.250,90", "R$ 89.90")
 * para centavos inteiros. Retorna null se não for possível interpretar.
 */
export function parseBrazilianCurrencyToCents(raw: string): number | null {
  if (!raw) return null;
  let cleaned = raw.replace(/R\$/gi, '').replace(/\s+/g, '').trim();
  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Formato "1.234,56" -> remove separador de milhar "." e troca "," por "."
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (hasComma) {
    // Formato "123,45" -> troca "," por "."
    cleaned = cleaned.replace(',', '.');
  } else if (hasDot) {
    // Se tiver mais de um ponto ("1.000.000") ou 3 dígitos após ponto ("1.250"), é milhar
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return null;
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

export function formatMonthYearLabel(monthKey: MonthKey): string {
  const { year, month } = parseMonthKey(monthKey);
  const name = MONTH_NAMES_PT[month - 1] ?? 'Mês';
  return `${name} de ${year}`;
}

export function formatMonthShortYear(monthKey: MonthKey): string {
  const { year, month } = parseMonthKey(monthKey);
  const short = MONTH_SHORT_PT[month - 1] ?? '';
  return `${short}/${String(year).slice(-2)}`;
}

export function formatShortDateBr(dateStr: string): string {
  const [, month, day] = dateStr.split('-');
  if (!month || !day) return dateStr;
  return `${day}/${month}`;
}

export function formatFullDateBr(dateStr: string): string {
  const date = parseDateKey(dateStr);
  const day = date.getDate();
  const monthName = MONTH_NAMES_PT[date.getMonth()]?.toLowerCase() ?? '';
  return `${day} de ${monthName}`;
}

export function formatDateWithYearBr(dateStr: string): string {
  const [year, month, day] = dateStr.split('-');
  if (!year || !month || !day) return dateStr;
  return `${day}/${month}/${year}`;
}

export function getFriendlyGreeting(hour: number = new Date().getHours(), userName?: string): string {
  let base = 'Olá';
  if (hour >= 5 && hour < 12) base = 'Bom dia';
  else if (hour >= 12 && hour < 18) base = 'Boa tarde';
  else base = 'Boa noite';

  const trimmed = userName?.trim();
  return trimmed ? `${base}, ${trimmed}!` : `${base}!`;
}
