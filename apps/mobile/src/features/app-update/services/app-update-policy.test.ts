import assert from 'node:assert/strict';
import test from 'node:test';
import type { AndroidReleaseMetadata } from '../types';
import { hasAndroidUpdateAvailable, parseAndroidRelease, resolveUpdateRetry } from './app-update-policy';

const installed = { versionName: '2.9.0', buildNumber: 10, applicationId: null };
const offered: AndroidReleaseMetadata = {
  platform: 'android',
  versionName: '2.10.0',
  buildNumber: 11,
  required: true,
  publishedAt: '2026-01-01T00:00:00Z',
  changelog: null,
  downloadUrl: 'https://example.test/latest/download',
  sha256: 'ab'.repeat(32),
  fileSizeBytes: 1234,
};

test('resposta incompleta não dispensa uma oferta obrigatória como se fosse 404', () => {
  assert.deepEqual(parseAndroidRelease(offered), offered);
  for (const payload of [
    null,
    { ...offered, versionName: ' ' },
    { ...offered, downloadUrl: '' },
    { ...offered, required: undefined },
  ]) {
    assert.throws(() => parseAndroidRelease(payload), /incompletos/);
  }
});

test('a seleção prioriza o build e compara versões numéricas se faltar um build', () => {
  assert.equal(hasAndroidUpdateAvailable(installed, { ...offered, versionName: '2.8' }), true);
  assert.equal(hasAndroidUpdateAvailable(installed, { ...offered, buildNumber: 9 }), false);
  assert.equal(hasAndroidUpdateAvailable({ ...installed, buildNumber: 0 }, offered), true);
  assert.equal(hasAndroidUpdateAvailable(installed, { ...offered, buildNumber: 0, versionName: '2.9' }), false);
});

test('encerra a atualização mesmo obrigatória se a API retornar 404 ou não houver build mais novo', () => {
  for (const current of [null, { ...offered, buildNumber: 10 }, { ...offered, buildNumber: 9 }]) {
    assert.deepEqual(resolveUpdateRetry(installed, offered, current), { action: 'dismiss' });
  }
});

test('pede confirmação antes de baixar uma publicação ou exigência diferente', () => {
  for (const change of [
    { buildNumber: 12 }, { versionName: '2.10.1' }, { required: false },
    { sha256: 'cd'.repeat(32) }, { fileSizeBytes: 1235 },
    { publishedAt: null }, { changelog: 'Notas revisadas' },
  ]) {
    const release = { ...offered, ...change };
    assert.deepEqual(resolveUpdateRetry(installed, offered, release), { action: 'confirm', release });
  }
});

test('repete o download da mesma publicação com o endereço retornado na nova consulta', () => {
  const release = { ...offered, sha256: offered.sha256.toUpperCase(), downloadUrl: 'https://example.test/novo' };
  assert.deepEqual(resolveUpdateRetry(installed, offered, release), { action: 'download', release });
});
