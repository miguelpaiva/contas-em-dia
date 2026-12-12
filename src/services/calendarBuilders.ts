import { formatCurrencyCents } from '@/utils/format';

export interface CalendarEventInput {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  amountCents: number;
  notes?: string | null;
  notifyHour?: number;
  notifyMinute?: number;
  isMonthly?: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatGoogleDateTimeLocal(dateStr: string, hour: number, minute: number): string {
  const [y, m, d] = dateStr.split('-');
  return `${y}${m}${d}T${pad2(hour)}${pad2(minute)}00`;
}

export function buildGoogleCalendarUrl(input: CalendarEventInput): string {
  const hour = input.notifyHour ?? 9;
  const minute = input.notifyMinute ?? 0;
  const endHour = Math.min(23, hour + 1);

  const startStr = formatGoogleDateTimeLocal(input.dueDate, hour, minute);
  const endStr = formatGoogleDateTimeLocal(input.dueDate, endHour, minute);

  const valueFormatted = formatCurrencyCents(input.amountCents);
  const text = `Pagar: ${input.title} (${valueFormatted})`;
  const detailsLines = [
    `Lembrete criado pelo app Contas em Dia.`,
    `Valor previsto: ${valueFormatted}`,
  ];
  if (input.notes?.trim()) {
    detailsLines.push(`Anotação: ${input.notes.trim()}`);
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text,
    dates: `${startStr}/${endStr}`,
    details: detailsLines.join('\n'),
  });

  if (input.isMonthly) {
    params.set('recur', 'RRULE:FREQ=MONTHLY');
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildIcsContent(events: CalendarEventInput[]): string {
  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Contas em Dia//Lembretes Financeiros//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const ev of events) {
    const hour = ev.notifyHour ?? 9;
    const minute = ev.notifyMinute ?? 0;
    const endHour = Math.min(23, hour + 1);
    const startStr = formatGoogleDateTimeLocal(ev.dueDate, hour, minute);
    const endStr = formatGoogleDateTimeLocal(ev.dueDate, endHour, minute);
    const valueFormatted = formatCurrencyCents(ev.amountCents);

    const summary = escapeIcsText(`Pagar: ${ev.title} (${valueFormatted})`);
    const description = escapeIcsText(
      `Lembrete do Contas em Dia.\nValor: ${valueFormatted}${
        ev.notes?.trim() ? `\nObservação: ${ev.notes.trim()}` : ''
      }`
    );

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:contasemdia-${ev.id}@contasemdia.app`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${startStr}`);
    lines.push(`DTEND:${endStr}`);
    lines.push(`SUMMARY:${summary}`);
    lines.push(`DESCRIPTION:${description}`);
    if (ev.isMonthly) {
      lines.push('RRULE:FREQ=MONTHLY');
    }
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${summary}`);
    lines.push('TRIGGER:-P1D');
    lines.push('END:VALARM');
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${summary}`);
    lines.push('TRIGGER:-PT30M');
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
