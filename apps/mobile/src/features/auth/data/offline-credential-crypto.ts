import { gcm } from '@noble/ciphers/aes';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';
import { utf8ToBytes } from '@noble/hashes/utils';
import { decodeBase64, encodeBase64 } from './password-hash';

const ENVELOPE_VERSION = 'v1';
const ENCRYPTION_CONTEXT = utf8ToBytes('pdt-offline-verifier-encryption:v1');

function deriveEncryptionKey(verifierKeyBase64: string): Uint8Array {
  return hkdf(
    sha256,
    decodeBase64(verifierKeyBase64),
    new Uint8Array(),
    ENCRYPTION_CONTEXT,
    32,
  );
}

export function encryptOfflineCredentialVerifier(
  verifierBase64: string,
  verifierKeyBase64: string,
  nonce: Uint8Array,
): string {
  if (nonce.length !== 12) throw new Error('Nonce AES-GCM inválido.');
  const ciphertext = gcm(
    deriveEncryptionKey(verifierKeyBase64),
    nonce,
  ).encrypt(decodeBase64(verifierBase64));
  return [ENVELOPE_VERSION, encodeBase64(nonce), encodeBase64(ciphertext)].join('.');
}

export function decryptOfflineCredentialVerifier(
  envelope: string,
  verifierKeyBase64: string,
): string {
  const [version, nonceBase64, ciphertextBase64, extra] = envelope.split('.');
  if (
    version !== ENVELOPE_VERSION ||
    !nonceBase64 ||
    !ciphertextBase64 ||
    extra != null
  ) {
    throw new Error('Formato de credencial offline inválido.');
  }
  const plaintext = gcm(
    deriveEncryptionKey(verifierKeyBase64),
    decodeBase64(nonceBase64),
  ).decrypt(decodeBase64(ciphertextBase64));
  return encodeBase64(plaintext);
}
