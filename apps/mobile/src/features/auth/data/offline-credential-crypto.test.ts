import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decryptOfflineCredentialVerifier,
  encryptOfflineCredentialVerifier,
} from './offline-credential-crypto';
import { encodeBase64 } from './password-hash';

test('cifra e decifra o verificador local com AES-GCM', () => {
  const key = encodeBase64(new Uint8Array(Array.from({ length: 32 }, (_, i) => i + 1)));
  const verifier = encodeBase64(new Uint8Array([1, 3, 5, 7, 9, 11, 13, 15]));
  const nonce = new Uint8Array(Array.from({ length: 12 }, (_, i) => 20 + i));

  const encrypted = encryptOfflineCredentialVerifier(verifier, key, nonce);
  assert.equal(encrypted.includes(verifier), false);
  assert.equal(decryptOfflineCredentialVerifier(encrypted, key), verifier);
});

test('AES-GCM rejeita chave incorreta e envelope adulterado', () => {
  const key = encodeBase64(new Uint8Array(32).fill(1));
  const otherKey = encodeBase64(new Uint8Array(32).fill(2));
  const encrypted = encryptOfflineCredentialVerifier(
    encodeBase64(new Uint8Array([4, 5, 6])),
    key,
    new Uint8Array(12).fill(3),
  );

  assert.throws(() => decryptOfflineCredentialVerifier(encrypted, otherKey));
  assert.throws(() => decryptOfflineCredentialVerifier(`${encrypted}AA`, key));
});
