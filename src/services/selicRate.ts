import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseSelicPayload } from '@/utils/savingsRules';

const CACHE_KEY = '@contasemdia/selic_cache_v1';
const SERIES_URL =
  'https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json';

export interface SelicSnapshot {
  annualPercent: number;
  referenceDate: string;
  fetchedAt: string;
}

export async function loadCachedSelic(): Promise<SelicSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SelicSnapshot>;
    if (typeof parsed.annualPercent !== 'number' || !Number.isFinite(parsed.annualPercent)) {
      return null;
    }
    return {
      annualPercent: parsed.annualPercent,
      referenceDate: typeof parsed.referenceDate === 'string' ? parsed.referenceDate : '',
      fetchedAt: typeof parsed.fetchedAt === 'string' ? parsed.fetchedAt : '',
    };
  } catch {
    return null;
  }
}

/** Lê a meta Selic oficial. Se a rede falhar, devolve o último número salvo no aparelho. */
export async function getSelicRate(): Promise<SelicSnapshot | null> {
  try {
    const response = await fetch(SERIES_URL);
    if (!response.ok) throw new Error(String(response.status));
    const parsed = parseSelicPayload(await response.json());
    if (!parsed) throw new Error('payload');
    const snapshot: SelicSnapshot = {
      ...parsed,
      fetchedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
    return snapshot;
  } catch {
    return loadCachedSelic();
  }
}
