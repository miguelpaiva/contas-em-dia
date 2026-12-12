import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AppSettings } from '@/types/finance';

const SETTINGS_KEY = '@contasemdia/settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'light',
  largeText: false,
  notificationsEnabled: true,
  notifyDaysBefore: [3, 1, 0],
  notifyHour: 9,
  notifyMinute: 0,
  autoAddToCalendar: false,
  preferredCalendarId: null,
  preferredCalendarTitle: null,
  onboardingCompleted: false,
  userName: '',
};

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      notifyDaysBefore: Array.isArray(parsed.notifyDaysBefore)
        ? parsed.notifyDaysBefore
        : DEFAULT_SETTINGS.notifyDaysBefore,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(next: AppSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
}
