import bcrypt from 'bcryptjs';
import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha256';
import { utf8ToBytes } from '@noble/hashes/utils';

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function decodeBase64(value: string): Uint8Array {
  const normalized = value.replace(/\s/g, '').replace(/=+$/, '');
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const character of normalized) {
    const index = BASE64_ALPHABET.indexOf(character);
    if (index < 0) throw new Error('Valor base64 inválido.');
    buffer = (buffer << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

export function encodeBase64(value: Uint8Array): string {
  let output = '';
  for (let index = 0; index < value.length; index += 3) {
    const first = value[index] ?? 0;
    const second = value[index + 1] ?? 0;
    const third = value[index + 2] ?? 0;
    const packed = (first << 16) | (second << 8) | third;
    output += BASE64_ALPHABET[(packed >> 18) & 63];
    output += BASE64_ALPHABET[(packed >> 12) & 63];
    output += index + 1 < value.length ? BASE64_ALPHABET[(packed >> 6) & 63] : '=';
    output += index + 2 < value.length ? BASE64_ALPHABET[packed & 63] : '=';
  }
  return output;
}

export function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
}

export async function verifyDeviceBoundPassword(input: {
  password: string;
  bcryptSalt: string;
  verifierKeyBase64: string;
  expectedVerifierBase64: string;
}): Promise<boolean> {
  if (!input.bcryptSalt || !input.verifierKeyBase64 || !input.expectedVerifierBase64) {
    return false;
  }
  const candidateHash = await bcrypt.hash(input.password, input.bcryptSalt);
  const candidateVerifier = hmac(
    sha256,
    decodeBase64(input.verifierKeyBase64),
    utf8ToBytes(candidateHash),
  );
  return constantTimeEqual(
    candidateVerifier,
    decodeBase64(input.expectedVerifierBase64),
  );
}

export function computeOfflineBlockMs(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  if (failedAttempts === 5) return 60_000;
  if (failedAttempts === 6) return 5 * 60_000;
  if (failedAttempts === 7) return 15 * 60_000;
  return 60 * 60_000;
}
