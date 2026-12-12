import type { MonthKey } from '@/types/finance';

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function getTodayDateKey(now: Date = new Date()): string {
  return toDateKey(now);
}

export function getCurrentMonthKey(now: Date = new Date()): MonthKey {
  const year = now.getFullYear();
  const month = pad2(now.getMonth() + 1);
  return `${year}-${month}`;
}

export function parseMonthKey(monthKey: MonthKey): { year: number; month: number } {
  const [y, m] = monthKey.split('-').map(Number);
  return { year: y, month: m };
}

export function shiftMonthKey(monthKey: MonthKey, deltaMonths: number): MonthKey {
  const { year, month } = parseMonthKey(monthKey);
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return `${nextYear}-${pad2(nextMonth)}`;
}

export function compareMonthKeys(a: MonthKey, b: MonthKey): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function daysInMonth(year: number, month1to12: number): number {
  return new Date(year, month1to12, 0).getDate();
}

export function clampDayForMonth(monthKey: MonthKey, preferredDay: number): number {
  const { year, month } = parseMonthKey(monthKey);
  const maxDay = daysInMonth(year, month);
  const safeDay = Math.max(1, Math.min(preferredDay, maxDay));
  return safeDay;
}

export function buildSafeDueDate(monthKey: MonthKey, preferredDay: number): string {
  const safeDay = clampDayForMonth(monthKey, preferredDay);
  return `${monthKey}-${pad2(safeDay)}`;
}

export function parseDateKey(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1, 12, 0, 0, 0);
}

export function diffDaysBetween(fromDateStr: string, toDateStr: string): number {
  const from = parseDateKey(fromDateStr);
  const to = parseDateKey(toDateStr);
  const utcFrom = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const utcTo = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((utcTo - utcFrom) / (1000 * 60 * 60 * 24));
}

export function diffDaysFromToday(dueDateStr: string, todayStr: string = getTodayDateKey()): number {
  return diffDaysBetween(todayStr, dueDateStr);
}

/**
 * Calcula em qual mês de fatura (pelo mês de vencimento da fatura) uma compra no cartão cai.
 *
 * Exemplo prático:
 * - Cartão fecha dia 03 e vence dia 10:
 *   Compra dia 02/12 -> fecha 03/12 -> vence 10/12 (2026-12)
 *   Compra dia 05/12 -> fecha 03/01 -> vence 10/01 (2027-01)
 * - Cartão fecha dia 25 e vence dia 05 (vence no mês seguinte ao fechamento):
 *   Compra dia 10/12 -> fecha 25/12 -> vence 05/01 (2027-01)
 *   Compra dia 28/12 -> fecha 25/01 -> vence 05/02 (2027-02)
 */
export function computeCardStatementMonth(
  purchaseDateStr: string,
  closingDay: number,
  dueDay: number
): MonthKey {
  const [yearStr, monthStr, dayStr] = purchaseDateStr.split('-');
  const purchaseMonth: MonthKey = `${Number(yearStr)}-${monthStr}`;
  const purchaseDay = Number(dayStr);

  const closingMonth =
    purchaseDay <= closingDay ? purchaseMonth : shiftMonthKey(purchaseMonth, 1);

  return dueDay < closingDay ? shiftMonthKey(closingMonth, 1) : closingMonth;
}
