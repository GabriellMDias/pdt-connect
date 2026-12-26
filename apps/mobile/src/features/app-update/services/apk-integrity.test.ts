import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { ApkIntegrityError, verifyAndroidApk } from './apk-integrity';

const bytes = new Uint8Array(256 * 1024 + 13).map((_, index) => index % 251);
const expected = {
  fileSizeBytes: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
};

function localFile() {
  const file = {
    exists: true,
    size: bytes.length,
    opened: 0,
    closed: 0,
    read(offset: number, length: number) {
      return bytes.slice(offset, offset + length);
    },
    open() {
      file.opened++;
      let offset = 0;
      return {
        readBytes(length: number) {
          const block = file.read(offset, length);
          offset += block.length;
          return block;
        },
        close() { file.closed++; },
      };
    },
  };
  return file;
}

test('confere SHA-256 em blocos limitados, inclusive leituras curtas e último bloco parcial', async () => {
  const file = localFile();
  file.read = (offset, length) => {
    assert.ok(length > 0 && length <= 64 * 1024);
    return bytes.slice(offset, offset + Math.min(31999, length));
  };
  const progress: number[] = [];
  await verifyAndroidApk(file, { ...expected, sha256: expected.sha256.toUpperCase() }, (n) => progress.push(n));
  assert.equal(progress.at(-1), 1);
  assert.ok(progress.every((n, index) => n > (progress[index - 1] ?? 0) && n <= 1));
  assert.equal(file.closed, 1);
});

test('rejeita SHA-256 ou tamanho inválido antes de abrir o arquivo', async () => {
  const file = localFile();
  for (const sha256 of ['', '1'.repeat(63), 'z'.repeat(64), '1'.repeat(65)]) {
    await assert.rejects(verifyAndroidApk(file, { ...expected, sha256 }), ApkIntegrityError);
  }
  for (const fileSizeBytes of [0, -1, 1.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(verifyAndroidApk(file, { ...expected, fileSizeBytes }), ApkIntegrityError);
  }
  assert.equal(file.opened, 0);
});

test('arquivo ausente, truncado ou maior que o anunciado não é aberto', async () => {
  const file = localFile();
  file.exists = false;
  await assert.rejects(verifyAndroidApk(file, expected), ApkIntegrityError);
  file.exists = true;
  for (const size of [0, bytes.length - 1, bytes.length + 1]) {
    file.size = size;
    await assert.rejects(verifyAndroidApk(file, expected), ApkIntegrityError);
  }
  assert.equal(file.opened, 0);
});

test('detecta alteração de um byte em nova tentativa de instalação e fecha o arquivo', async () => {
  const file = localFile();
  await verifyAndroidApk(file, expected);
  file.read = (offset, length) => {
    const block = bytes.slice(offset, offset + length);
    if (offset === 0) block[0] ^= 1;
    return block;
  };
  const progress: number[] = [];
  await assert.rejects(verifyAndroidApk(file, expected, (n) => progress.push(n)), ApkIntegrityError);
  assert.equal(progress.includes(1), false);
  assert.equal(file.closed, 2);
});

test('recusa mudança de tamanho durante a leitura mesmo com os bytes esperados', async () => {
  const file = localFile();
  file.read = (offset, length) => {
    file.size++;
    return bytes.slice(offset, offset + length);
  };
  await assert.rejects(verifyAndroidApk(file, expected), ApkIntegrityError);
  assert.equal(file.closed, 1);
});

test('fecha o arquivo em fim prematuro, bloco excessivo ou erro de leitura', async () => {
  const file = localFile();
  file.read = () => new Uint8Array(0);
  await assert.rejects(verifyAndroidApk(file, expected), ApkIntegrityError);
  file.read = (_, length) => new Uint8Array(length + 1);
  await assert.rejects(verifyAndroidApk(file, expected), ApkIntegrityError);
  file.read = () => { throw new Error('leitura interrompida'); };
  await assert.rejects(verifyAndroidApk(file, expected), /leitura interrompida/);
  assert.equal(file.closed, 3);
});
