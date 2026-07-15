import assert from 'node:assert/strict';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha256';
import { utf8ToBytes } from '@noble/hashes/utils';
import {
  computeOfflineBlockMs,
  constantTimeEqual,
  decodeBase64,
  verifyDeviceBoundPassword,
} from './password-hash';

function encodeBase64(value: Uint8Array): string {
  return Buffer.from(value).toString('base64');
}

test('valida um bcrypt somente com o verificador vinculado ao dispositivo', async () => {
  const password = 'senha-segura';
  const hash = await bcrypt.hash(password, 4);
  const key = new Uint8Array(Array.from({ length: 32 }, (_, index) => index + 1));
  const verifier = hmac(sha256, key, utf8ToBytes(hash));

  assert.equal(
    await verifyDeviceBoundPassword({
      password,
      bcryptSalt: hash.slice(0, 29),
      verifierKeyBase64: encodeBase64(key),
      expectedVerifierBase64: encodeBase64(verifier),
    }),
    true,
  );
  assert.equal(
    await verifyDeviceBoundPassword({
      password: 'incorreta',
      bcryptSalt: hash.slice(0, 29),
      verifierKeyBase64: encodeBase64(key),
      expectedVerifierBase64: encodeBase64(verifier),
    }),
    false,
  );
});

test('comparacao constante considera tamanho e conteudo', () => {
  assert.equal(constantTimeEqual(decodeBase64('AQID'), decodeBase64('AQID')), true);
  assert.equal(constantTimeEqual(decodeBase64('AQID'), decodeBase64('AQIE')), false);
  assert.equal(constantTimeEqual(decodeBase64('AQID'), decodeBase64('AQI=')), false);
});

test('backoff de tentativas offline e progressivo', () => {
  assert.equal(computeOfflineBlockMs(4), 0);
  assert.equal(computeOfflineBlockMs(5), 60_000);
  assert.equal(computeOfflineBlockMs(6), 300_000);
  assert.equal(computeOfflineBlockMs(7), 900_000);
  assert.equal(computeOfflineBlockMs(8), 3_600_000);
});
