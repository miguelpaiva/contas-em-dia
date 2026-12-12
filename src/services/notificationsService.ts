import {
  AndroidImportance,
  IosAuthorizationStatus,
  SchedulableTriggerInputTypes,
  cancelAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

import type {
  AppSettings,
  CardStatementStatus,
  CreditCard,
  EntryItem,
} from '@/types/finance';
import { getCurrentMonthKey, parseDateKey, shiftMonthKey } from '@/utils/dates';
import { computeCardStatementSummaries } from '@/utils/financeRules';
import { formatCurrencyCents, formatShortDateBr } from '@/utils/format';

const CHANNEL_ID = 'vencimentos';
let initialized = false;

export function configureNotificationHandler(): void {
  if (initialized || Platform.OS === 'web') return;
  initialized = true;

  setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Lembretes de Contas',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
    lightColor: '#0E9F77',
    sound: 'default',
  });
}

export async function getNotificationPermissionStatus(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const settings = await getPermissionsAsync();
  return (
    settings.granted ||
    settings.ios?.status === IosAuthorizationStatus.PROVISIONAL
  );
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  configureNotificationHandler();
  await ensureAndroidChannel();

  const current = await getPermissionsAsync();
  if (
    current.granted ||
    current.ios?.status === IosAuthorizationStatus.PROVISIONAL
  ) {
    return true;
  }

  const requested = await requestPermissionsAsync();
  return (
    requested.granted ||
    requested.ios?.status === IosAuthorizationStatus.PROVISIONAL
  );
}

interface PendingReminderTarget {
  id: string;
  title: string;
  amountCents: number;
  dueDate: string;
  kindLabel: 'conta' | 'fatura';
}

function buildNotificationCopy(
  target: PendingReminderTarget,
  daysBefore: number
): { title: string; body: string } {
  const value = formatCurrencyCents(target.amountCents);
  const dateLabel = formatShortDateBr(target.dueDate);

  if (daysBefore <= 0) {
    return {
      title: `Vence hoje: ${target.title}`,
      body: `Valor: ${value}. Se já pagou, toque para marcar como paga no Contas em Dia.`,
    };
  }
  if (daysBefore === 1) {
    return {
      title: `Lembrete: ${target.title} vence amanhã!`,
      body: `Valor previsto: ${value} (dia ${dateLabel}). Evite pagar juros.`,
    };
  }
  return {
    title: `Falta pouco: ${target.title} vence em ${daysBefore} dias`,
    body: `Vencimento em ${dateLabel} • Valor: ${value}.`,
  };
}

export async function syncDueNotifications(params: {
  entries: EntryItem[];
  cards: CreditCard[];
  cardStatements: CardStatementStatus[];
  settings: AppSettings;
}): Promise<number> {
  if (Platform.OS === 'web') return 0;

  configureNotificationHandler();
  await ensureAndroidChannel();

  try {
    await cancelAllScheduledNotificationsAsync();
  } catch {
    return 0;
  }

  if (!params.settings.notificationsEnabled) {
    return 0;
  }

  const hasPermission = await getNotificationPermissionStatus();
  if (!hasPermission) {
    return 0;
  }

  const now = new Date();
  const maxAheadMs = 60 * 24 * 60 * 60 * 1000;
  const targets: PendingReminderTarget[] = [];

  // Contas avulsas / fixas / aluguel não pagas (não duplicar itens individuais de cartão, pois avisamos pela fatura do cartão)
  for (const entry of params.entries) {
    if (entry.kind !== 'expense' || entry.isPaid || entry.cardId) continue;
    targets.push({
      id: entry.id,
      title: entry.title,
      amountCents: entry.amountCents,
      dueDate: entry.dueDate,
      kindLabel: 'conta',
    });
  }

  // Faturas de cartão (mês atual e próximo mês)
  const currentMonth = getCurrentMonthKey(now);
  const nextMonth = shiftMonthKey(currentMonth, 1);

  for (const month of [currentMonth, nextMonth]) {
    const summaries = computeCardStatementSummaries({
      cards: params.cards,
      entries: params.entries,
      month,
      statementStatuses: params.cardStatements,
    });

    for (const s of summaries) {
      if (s.unpaidCents <= 0 || s.isPaid) continue;
      targets.push({
        id: `card_${s.card.id}_${month}`,
        title: `Fatura ${s.card.name}`,
        amountCents: s.unpaidCents,
        dueDate: s.dueDate,
        kindLabel: 'fatura',
      });
    }
  }

  const daysOffsets =
    params.settings.notifyDaysBefore.length > 0
      ? params.settings.notifyDaysBefore
      : [1, 0];

  let scheduledCount = 0;

  for (const target of targets) {
    const baseDue = parseDateKey(target.dueDate);

    for (const daysBefore of daysOffsets) {
      const triggerDate = new Date(
        baseDue.getFullYear(),
        baseDue.getMonth(),
        baseDue.getDate() - daysBefore,
        params.settings.notifyHour,
        params.settings.notifyMinute,
        0
      );

      const deltaMs = triggerDate.getTime() - now.getTime();
      if (deltaMs <= 30_000 || deltaMs > maxAheadMs) {
        continue;
      }

      const copy = buildNotificationCopy(target, daysBefore);

      await scheduleNotificationAsync({
        content: {
          title: copy.title,
          body: copy.body,
          sound: 'default',
          data: { targetId: target.id, dueDate: target.dueDate },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
          channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
        },
      });
      scheduledCount += 1;

      if (scheduledCount >= 56) {
        // Limite seguro no iOS (64 notificações locais pendentes no máximo)
        return scheduledCount;
      }
    }
  }

  return scheduledCount;
}

export async function sendTestNotification(): Promise<void> {
  if (Platform.OS === 'web') {
    throw new Error('Notificações locais funcionam no celular Android e iOS.');
  }

  const granted = await requestNotificationPermission();
  if (!granted) {
    throw new Error(
      'Permissão de notificações não liberada. Ative nos ajustes do seu celular.'
    );
  }

  await scheduleNotificationAsync({
    content: {
      title: 'Tudo certo com seus avisos! ✅',
      body: 'O Contas em Dia vai te lembrar antes das suas contas vencerem.',
      sound: 'default',
    },
    trigger: {
      type: SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 2,
      channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
    },
  });
}
