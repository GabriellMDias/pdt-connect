import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyOfflineAccess,
  normalizeUsername,
  type OfflineAccessCandidate,
} from './offline-auth-policy';

const validUser: OfflineAccessCandidate = {
  active: true,
  mobileEnabled: true,
  deletedAt: null,
  credentialAlgorithm: 'bcrypt-hmac-sha256',
  credentialSalt: '$2b$10$1234567890123456789012',
  credentialVerifier: 'v1.nonce.ciphertext',
};

test('normaliza username com a mesma regra trim e lowercase', () => {
  assert.equal(normalizeUsername('  Usuario@Empresa.COM  '), 'usuario@empresa.com');
});

test('classifica usuario nao sincronizado, inativo e sem acesso mobile', () => {
  assert.equal(classifyOfflineAccess(null), 'not_synced');
  assert.equal(classifyOfflineAccess({ ...validUser, active: false }), 'inactive');
  assert.equal(
    classifyOfflineAccess({ ...validUser, deletedAt: '2026-07-14T12:00:00.000Z' }),
    'inactive',
  );
  assert.equal(
    classifyOfflineAccess({ ...validUser, mobileEnabled: false }),
    'mobile_disabled',
  );
});

test('exige verificador vinculado ao dispositivo', () => {
  assert.equal(classifyOfflineAccess(validUser), null);
  assert.equal(
    classifyOfflineAccess({ ...validUser, credentialVerifier: null }),
    'credential_unavailable',
  );
  assert.equal(
    classifyOfflineAccess({ ...validUser, credentialAlgorithm: 'bcrypt' }),
    'credential_unavailable',
  );
});
