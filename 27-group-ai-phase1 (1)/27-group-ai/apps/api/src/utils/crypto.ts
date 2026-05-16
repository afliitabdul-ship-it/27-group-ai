// ============================================================
// 27 GROUP AI — ENCRYPTION UTILITIES
// For storing sensitive integration credentials
// ============================================================
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';
import { env } from '../config/env.js';

const ALGORITHM = 'aes-256-gcm';
const KEY_LEN = 32;
const IV_LEN = 16;
const TAG_LEN = 16;
const SALT = 'salt-27group-ai';

function getKey(): Buffer {
  return scryptSync(env.ENCRYPTION_KEY, SALT, KEY_LEN);
}

export function encrypt(plaintext: string): string {
  const key = getKey();
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return Buffer.concat([iv, tag, encrypted]).toString('base64');
}

export function decrypt(ciphertext: string): string {
  const key = getKey();
  const buf = Buffer.from(ciphertext, 'base64');

  const iv = buf.subarray(0, IV_LEN);
  const tag = buf.subarray(IV_LEN, IV_LEN + TAG_LEN);
  const encrypted = buf.subarray(IV_LEN + TAG_LEN);

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  return decipher.update(encrypted) + decipher.final('utf8');
}

// Encrypt an object's sensitive keys (for storing integration credentials)
export function encryptCredentials(
  credentials: Record<string, string>
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(credentials).map(([k, v]) => [k, encrypt(v)])
  );
}

export function decryptCredentials(
  encrypted: Record<string, string>
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(encrypted).map(([k, v]) => [k, decrypt(v)])
  );
}
