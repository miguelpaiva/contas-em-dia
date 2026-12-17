import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes, bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

function bytesToUtf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

import type { AppBackupSnapshot } from '@/types/finance';

import { validateBackupSnapshot } from './backupSnapshot';

const MAGIC = 'CED1';
const ITERATIONS = 120_000;
const SALT_LEN = 16;
const IV_LEN = 12;

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(out);
    return out;
  }
  for (let i = 0; i < length; i += 1) {
    out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

function deriveKey(password: string, salt: Uint8Array): Uint8Array {
  return pbkdf2(sha256, utf8ToBytes(password), salt, {
    c: ITERATIONS,
    dkLen: 32,
  });
}

/** Envelope JSON criptografado (AES-256-GCM + PBKDF2). */
export type EncryptedBackupFile = {
  format: 'contas-em-dia-encrypted';
  version: 1;
  /** hex: salt(16) + iv(12) + ciphertext+tag */
  payload: string;
};

export function isEncryptedBackupFile(value: unknown): value is EncryptedBackupFile {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    obj.format === 'contas-em-dia-encrypted' &&
    obj.version === 1 &&
    typeof obj.payload === 'string'
  );
}

export async function encryptBackupSnapshot(
  snapshot: AppBackupSnapshot,
  password: string
): Promise<EncryptedBackupFile> {
  const trimmed = password.trim();
  if (trimmed.length < 6) {
    throw new Error('A senha precisa ter pelo menos 6 caracteres.');
  }

  const salt = randomBytes(SALT_LEN);
  const iv = randomBytes(IV_LEN);
  const key = deriveKey(trimmed, salt);
  const plaintext = utf8ToBytes(MAGIC + JSON.stringify(snapshot));
  const ciphertext = gcm(key, iv).encrypt(plaintext);

  const packed = new Uint8Array(salt.length + iv.length + ciphertext.length);
  packed.set(salt, 0);
  packed.set(iv, salt.length);
  packed.set(ciphertext, salt.length + iv.length);

  return {
    format: 'contas-em-dia-encrypted',
    version: 1,
    payload: bytesToHex(packed),
  };
}

export async function decryptBackupSnapshot(
  file: EncryptedBackupFile,
  password: string
): Promise<AppBackupSnapshot> {
  const trimmed = password.trim();
  if (!trimmed) {
    throw new Error('Digite a senha do backup.');
  }

  let packed: Uint8Array;
  try {
    packed = hexToBytes(file.payload);
  } catch {
    throw new Error('Arquivo criptografado inválido.');
  }

  if (packed.length <= SALT_LEN + IV_LEN) {
    throw new Error('Arquivo criptografado incompleto.');
  }

  const salt = packed.slice(0, SALT_LEN);
  const iv = packed.slice(SALT_LEN, SALT_LEN + IV_LEN);
  const ciphertext = packed.slice(SALT_LEN + IV_LEN);
  const key = deriveKey(trimmed, salt);

  let plaintext: Uint8Array;
  try {
    plaintext = gcm(key, iv).decrypt(ciphertext);
  } catch {
    throw new Error('Senha incorreta ou arquivo danificado.');
  }

  const text = bytesToUtf8(plaintext);
  if (!text.startsWith(MAGIC)) {
    throw new Error('Senha incorreta ou arquivo danificado.');
  }

  return validateBackupSnapshot(text.slice(MAGIC.length));
}
