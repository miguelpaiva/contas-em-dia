import * as Calendar from 'expo-calendar';
import { File, Paths } from 'expo-file-system';
import * as Linking from 'expo-linking';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { parseDateKey } from '@/utils/dates';
import { formatCurrencyCents } from '@/utils/format';

import {
  buildGoogleCalendarUrl,
  buildIcsContent,
  type CalendarEventInput,
} from './calendarBuilders';

export interface DeviceCalendarOption {
  id: string;
  title: string;
  subtitle: string;
  isGoogle: boolean;
  isPrimary: boolean;
  color: string;
}

function isGoogleCalendar(cal: Calendar.ExpoCalendar): boolean {
  const sourceType = String(cal.source?.type ?? '').toLowerCase();
  const sourceName = String(cal.source?.name ?? '').toLowerCase();
  const owner = String(cal.ownerAccount ?? '').toLowerCase();
  const title = String(cal.title ?? '').toLowerCase();

  return (
    sourceType.includes('google') ||
    sourceName.includes('google') ||
    sourceName.includes('gmail') ||
    owner.includes('@gmail.com') ||
    owner.includes('google') ||
    title.includes('gmail')
  );
}

export async function requestCalendarAccess(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Calendar.getCalendarPermissions();
  if (current.granted) return true;
  const requested = await Calendar.requestCalendarPermissions();
  return requested.granted;
}

export async function listWritableDeviceCalendars(): Promise<DeviceCalendarOption[]> {
  if (Platform.OS === 'web') return [];

  const granted = await requestCalendarAccess();
  if (!granted) return [];

  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const writable = calendars.filter((c) => c.allowsModifications);

  const mapped: DeviceCalendarOption[] = writable.map((c) => {
    const google = isGoogleCalendar(c);
    const owner = c.ownerAccount || c.source?.name || 'Agenda do aparelho';
    return {
      id: c.id,
      title: c.title || (google ? 'Google Agenda' : 'Agenda'),
      subtitle: google ? `Google Agenda • ${owner}` : owner,
      isGoogle: google,
      isPrimary: Boolean(c.isPrimary),
      color: c.color || '#0E9F77',
    };
  });

  mapped.sort((a, b) => {
    if (a.isGoogle !== b.isGoogle) return a.isGoogle ? -1 : 1;
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return a.title.localeCompare(b.title);
  });

  return mapped;
}

async function resolveOrCreateCalendarId(preferredCalendarId?: string | null): Promise<string> {
  const available = await listWritableDeviceCalendars();

  if (preferredCalendarId && available.some((c) => c.id === preferredCalendarId)) {
    return preferredCalendarId;
  }

  if (available.length > 0) {
    return available[0].id;
  }

  if (Platform.OS === 'ios') {
    const sources = Calendar.getSourcesSync();
    const defaultSource =
      sources.find((s) => s.type === Calendar.SourceType.LOCAL) ?? sources[0];
    const created = await Calendar.createCalendar({
      title: 'Contas em Dia',
      color: '#0E9F77',
      entityType: Calendar.EntityTypes.EVENT,
      sourceId: defaultSource?.id,
      source: defaultSource,
      name: 'Contas em Dia',
      ownerAccount: 'local',
      accessLevel: Calendar.CalendarAccessLevel.OWNER,
    });
    return created.id;
  }

  const created = await Calendar.createCalendar({
    title: 'Contas em Dia',
    color: '#0E9F77',
    name: 'Contas em Dia',
    ownerAccount: 'Contas em Dia',
    accessLevel: Calendar.CalendarAccessLevel.OWNER,
    source: {
      isLocalAccount: true,
      name: 'Contas em Dia',
      type: Calendar.SourceType.LOCAL,
    },
  });
  return created.id;
}

export async function saveBillDueToDeviceCalendar(params: {
  event: CalendarEventInput;
  existingEventId?: string | null;
  preferredCalendarId?: string | null;
}): Promise<{ eventId: string; calendarTitle: string }> {
  if (Platform.OS === 'web') {
    await openGoogleCalendarLink(params.event);
    return { eventId: 'web_link', calendarTitle: 'Google Agenda (Navegador)' };
  }

  const granted = await requestCalendarAccess();
  if (!granted) {
    throw new Error(
      'Permissão da agenda negada. Você pode liberar nas configurações ou usar o botão "Abrir no Google Agenda".'
    );
  }

  const calendarId = await resolveOrCreateCalendarId(params.preferredCalendarId);
  const calendar = await Calendar.ExpoCalendar.get(calendarId);

  const baseDate = parseDateKey(params.event.dueDate);
  const hour = params.event.notifyHour ?? 9;
  const minute = params.event.notifyMinute ?? 0;

  const startDate = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    hour,
    minute,
    0
  );
  const endDate = new Date(startDate.getTime() + 45 * 60 * 1000);

  const valueLabel = formatCurrencyCents(params.event.amountCents);
  const title = `Pagar: ${params.event.title} (${valueLabel})`;
  const notes = [
    `Lembrete do Contas em Dia.`,
    `Valor: ${valueLabel}`,
    params.event.notes?.trim() ? `Anotação: ${params.event.notes.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const payload = {
    title,
    startDate,
    endDate,
    notes,
    allDay: false,
    alarms: [
      { relativeOffset: -1440, method: Calendar.AlarmMethod.ALERT },
      { relativeOffset: -60, method: Calendar.AlarmMethod.ALERT },
    ],
  };

  if (params.existingEventId) {
    try {
      const existing = await Calendar.ExpoCalendarEvent.get(params.existingEventId);
      await existing.update(payload);
      return {
        eventId: existing.id,
        calendarTitle: calendar.title || 'Agenda do celular',
      };
    } catch {
      // Se o evento foi apagado manualmente da agenda, criamos outro abaixo.
    }
  }

  const created = await calendar.createEvent(payload);
  return {
    eventId: created.id,
    calendarTitle: calendar.title || 'Agenda do celular',
  };
}

export async function openGoogleCalendarLink(event: CalendarEventInput): Promise<void> {
  const url = buildGoogleCalendarUrl(event);
  await Linking.openURL(url);
}

export async function shareIcsEvents(
  events: CalendarEventInput[],
  filename: string = 'lembretes-contas-em-dia.ics'
): Promise<void> {
  const ics = buildIcsContent(events);

  if (Platform.OS === 'web') {
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(ics, { encoding: 'utf8' });

  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('Compartilhamento de arquivo não disponível neste aparelho.');
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/calendar',
    dialogTitle: 'Abrir na Agenda (Google, Apple ou Outlook)',
    UTI: 'com.apple.ical.ics',
  });
}

export { buildGoogleCalendarUrl, buildIcsContent, type CalendarEventInput };
