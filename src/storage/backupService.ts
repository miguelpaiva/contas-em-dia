import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { AppBackupSnapshot, AppSettings } from '@/types/finance';

import type { FinanceDataBundle } from './repository';

export function buildBackupSnapshot(
  data: FinanceDataBundle,
  settings: AppSettings
): AppBackupSnapshot {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    cards: data.cards,
    recurringTemplates: data.recurringTemplates,
    entries: data.entries,
    cardStatements: data.cardStatements,
    expenseLists: data.expenseLists,
    expenseListItems: data.expenseListItems,
    skippedRecurring: data.skippedRecurring,
    settings,
  };
}

export function validateBackupSnapshot(rawText: string): AppBackupSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('O arquivo escolhido não é um backup válido do Contas em Dia.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('O conteúdo do arquivo não tem os dados esperados.');
  }

  const obj = parsed as Record<string, unknown>;
  if (
    !Array.isArray(obj.entries) ||
    !Array.isArray(obj.cards) ||
    !Array.isArray(obj.recurringTemplates)
  ) {
    throw new Error(
      'Este arquivo não parece ser uma cópia de segurança feita pelo Contas em Dia.'
    );
  }

  return {
    version: typeof obj.version === 'number' ? obj.version : 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    cards: obj.cards as AppBackupSnapshot['cards'],
    recurringTemplates: obj.recurringTemplates as AppBackupSnapshot['recurringTemplates'],
    entries: obj.entries as AppBackupSnapshot['entries'],
    cardStatements: Array.isArray(obj.cardStatements)
      ? (obj.cardStatements as AppBackupSnapshot['cardStatements'])
      : [],
    expenseLists: Array.isArray(obj.expenseLists)
      ? (obj.expenseLists as AppBackupSnapshot['expenseLists'])
      : [],
    expenseListItems: Array.isArray(obj.expenseListItems)
      ? (obj.expenseListItems as AppBackupSnapshot['expenseListItems'])
      : [],
    skippedRecurring: Array.isArray(obj.skippedRecurring)
      ? (obj.skippedRecurring as AppBackupSnapshot['skippedRecurring'])
      : [],
    settings:
      obj.settings && typeof obj.settings === 'object'
        ? (obj.settings as Partial<AppSettings>)
        : undefined,
  };
}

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
