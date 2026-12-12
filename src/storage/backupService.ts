import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { AppBackupSnapshot, AppSettings } from '@/types/finance';

import {
  buildBackupSnapshot,
  validateBackupSnapshot,
} from './backupSnapshot';
import type { FinanceDataBundle } from './repository';

export { buildBackupSnapshot, validateBackupSnapshot } from './backupSnapshot';

export async function exportBackupFile(
  data: FinanceDataBundle,
  settings: AppSettings
): Promise<void> {
  const snapshot = buildBackupSnapshot(data, settings);
  const json = JSON.stringify(snapshot, null, 2);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `contas-em-dia-backup-${dateStamp}.json`;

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

export async function pickAndParseBackupFile(): Promise<AppBackupSnapshot | null> {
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

  return validateBackupSnapshot(content);
}
