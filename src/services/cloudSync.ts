import type { AppBackupSnapshot } from '@/types/finance';

import { validateBackupSnapshot } from '@/storage/backupSnapshot';

import { getSupabase, isSupabaseConfigured } from './supabaseClient';

export type CloudBackupMeta = {
  updatedAt: string | null;
  hasBackup: boolean;
};

export async function fetchCloudBackupMeta(userId: string): Promise<CloudBackupMeta> {
  const supabase = getSupabase();
  if (!supabase) {
    return { updatedAt: null, hasBackup: false };
  }

  const { data, error } = await supabase
    .from('user_backups')
    .select('updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Não foi possível consultar a nuvem.');
  }

  return {
    updatedAt: data?.updated_at ?? null,
    hasBackup: Boolean(data?.updated_at),
  };
}

export async function pushBackupToCloud(
  userId: string,
  snapshot: AppBackupSnapshot
): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) {
    throw new Error('Supabase não configurado. Defina as variáveis EXPO_PUBLIC_SUPABASE_*.');
  }

  const updatedAt = new Date().toISOString();
  const { error } = await supabase.from('user_backups').upsert(
    {
      user_id: userId,
      snapshot,
      updated_at: updatedAt,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    throw new Error(error.message || 'Não foi possível salvar na nuvem.');
  }

  return updatedAt;
}

export async function pullBackupFromCloud(userId: string): Promise<AppBackupSnapshot | null> {
  const supabase = getSupabase();
  if (!supabase) {
    throw new Error('Supabase não configurado. Defina as variáveis EXPO_PUBLIC_SUPABASE_*.');
  }

  const { data, error } = await supabase
    .from('user_backups')
    .select('snapshot')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Não foi possível baixar da nuvem.');
  }

  if (!data?.snapshot) return null;

  const raw =
    typeof data.snapshot === 'string'
      ? data.snapshot
      : JSON.stringify(data.snapshot);

  return validateBackupSnapshot(raw);
}

export function cloudSyncAvailable(): boolean {
  return isSupabaseConfigured();
}
