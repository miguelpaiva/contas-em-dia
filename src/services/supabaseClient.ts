import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupportedStorage, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

export function isSupabaseConfigured(): boolean {
  return Boolean(url && anonKey && !url.includes('SEU_PROJETO'));
}

/** No web, localStorage sincroniza o PKCE entre a aba do app e a do magic link. */
function createAuthStorage(): SupportedStorage {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    return {
      getItem: (key) => {
        try {
          return window.localStorage.getItem(key);
        } catch {
          return null;
        }
      },
      setItem: (key, value) => {
        try {
          window.localStorage.setItem(key, value);
        } catch {
          // ignore quota / private mode
        }
      },
      removeItem: (key) => {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // ignore
        }
      },
    };
  }
  return AsyncStorage;
}

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (client) return client;

  client = createClient(url, anonKey, {
    auth: {
      storage: createAuthStorage(),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'pkce',
    },
  });

  return client;
}

export function getAuthRedirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    // Sempre a origem atual — evita mismatch localhost vs 127.0.0.1
    return `${window.location.origin}/auth/callback`;
  }
  const configured = process.env.EXPO_PUBLIC_APP_URL?.trim();
  if (configured) {
    return `${configured.replace(/\/$/, '')}/auth/callback`;
  }
  return 'contasemdia://auth/callback';
}
