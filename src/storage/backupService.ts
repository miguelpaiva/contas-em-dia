import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { AppBackupSnapshot, AppSettings } from '@/types/finance';

import {
  buildBackupSnapshot,
  validateBackupSnapshot,
} from './backupSnapshot';
import {
  decryptBackupSnapshot,
  encryptBackupSnapshot,
  isEncryptedBackupFile,
  type EncryptedBackupFile,
} from './encryptedBackup';
import type { FinanceDataBundle } from './repository';

export { buildBackupSnapshot, validateBackupSnapshot } from './backupSnapshot';
export {
  decryptBackupSnapshot,
  encryptBackupSnapshot,
  isEncryptedBackupFile,
} from './encryptedBackup';

async function shareOrDownloadJson(filename: string, json: string): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([json], { type: 'application/json' });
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
  await file.write(json, { encoding: 'utf8' });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Não foi possível abrir o compartilhamento neste aparelho.');
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Salvar cópia do Contas em Dia',
    UTI: 'public.json',
  });
}

export async function exportBackupFile(
  data: FinanceDataBundle,
  settings: AppSettings,
  options?: { password?: string }
): Promise<void> {
  const snapshot = buildBackupSnapshot(data, settings);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const password = options?.password?.trim();

  if (password) {
    const encrypted = await encryptBackupSnapshot(snapshot, password);
    const filename = `contas-em-dia-backup-${dateStamp}.ced.json`;
    await shareOrDownloadJson(filename, JSON.stringify(encrypted, null, 2));
    return;
  }

  const filename = `contas-em-dia-backup-${dateStamp}.json`;
  await shareOrDownloadJson(filename, JSON.stringify(snapshot, null, 2));
}

export type PickedBackup =
  | { kind: 'plain'; snapshot: AppBackupSnapshot }
  | { kind: 'encrypted'; file: EncryptedBackupFile };

export async function pickBackupFile(): Promise<PickedBackup | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (res.canceled || !res.assets || res.assets.length === 0) {
    return null;
  }

  const asset = res.assets[0];
  let content = '';

  if (Platform.OS === 'web') {
    const response = await fetch(asset.uri);
    content = await response.text();
  } else {
    const file = new File(asset.uri);
    content = await file.text();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('O arquivo escolhido não é um backup válido do Contas em Dia.');
  }

  if (isEncryptedBackupFile(parsed)) {
    return { kind: 'encrypted', file: parsed };
  }

  return { kind: 'plain', snapshot: validateBackupSnapshot(content) };
}

/** @deprecated Prefer pickBackupFile + decrypt when needed. */
export async function pickAndParseBackupFile(
  password?: string
): Promise<AppBackupSnapshot | null> {
  const picked = await pickBackupFile();
  if (!picked) return null;
  if (picked.kind === 'plain') return picked.snapshot;
  if (!password?.trim()) {
    throw new Error('BACKUP_NEEDS_PASSWORD');
  }
  return decryptBackupSnapshot(picked.file, password);
}
