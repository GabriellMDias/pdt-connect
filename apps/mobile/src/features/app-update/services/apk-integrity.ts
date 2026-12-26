import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import type { FileHandle } from 'expo-file-system';
import type { ApkIntegrity } from '../types';

const CHUNK_BYTES = 64 * 1024;
const YIELD_INTERVAL_MS = 12;

type ApkFile = {
  readonly exists: boolean;
  readonly size: number;
  open(): Pick<FileHandle, 'readBytes' | 'close'>;
};

export class ApkIntegrityError extends Error {}

export function assertApkMetadata(expected: ApkIntegrity) {
  if (
    !Number.isSafeInteger(expected.fileSizeBytes) ||
    expected.fileSizeBytes <= 0 ||
    !/^[0-9a-f]{64}$/i.test(expected.sha256)
  ) {
    throw new ApkIntegrityError('A publicação não contém tamanho e SHA-256 válidos.');
  }
}

export async function verifyAndroidApk(
  file: ApkFile,
  expected: ApkIntegrity,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  assertApkMetadata(expected);
  if (!file.exists || file.size !== expected.fileSizeBytes) {
    throw new ApkIntegrityError('A APK está ausente ou tem tamanho diferente do publicado.');
  }

  const hash = sha256.create();
  const handle = file.open();
  try {
    let remaining = expected.fileSizeBytes;
    let lastYield = Date.now();
    let reportedPercent = 0;
    while (remaining > 0) {
      const length = Math.min(CHUNK_BYTES, remaining);
      const bytes = handle.readBytes(length);
      if (bytes.length === 0 || bytes.length > length) {
        throw new ApkIntegrityError('Não foi possível ler a APK completa.');
      }
      hash.update(bytes);
      remaining -= bytes.length;

      // Leitura e hash são síncronos. Libere a thread JS para atualizar o modal.
      if (remaining > 0 && Date.now() - lastYield >= YIELD_INTERVAL_MS) {
        const percent = Math.floor(100 * (1 - remaining / expected.fileSizeBytes));
        if (percent > reportedPercent) {
          reportedPercent = percent;
          onProgress?.(percent / 100);
        }
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        lastYield = Date.now();
      }
    }
    if (
      !file.exists ||
      file.size !== expected.fileSizeBytes ||
      bytesToHex(hash.digest()) !== expected.sha256.toLowerCase()
    ) {
      throw new ApkIntegrityError('A APK baixada difere da versão anunciada.');
    }
    onProgress?.(1);
  } finally {
    handle.close();
  }
}
