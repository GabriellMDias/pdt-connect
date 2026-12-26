import { ENV } from '@/src/config/env';
import type { AndroidReleaseMetadata } from '@/src/features/app-update/types';
import { parseAndroidRelease } from './app-update-policy';

function buildLatestMetadataUrl() {
  return `${ENV.API_URL}/mobile-updates/android/latest`;
}

export async function fetchLatestAndroidReleaseMetadata(
  timeoutMs = 3500,
): Promise<AndroidReleaseMetadata | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(buildLatestMetadataUrl(), {
      method: 'GET',
      signal: controller.signal,
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`Falha ao consultar a última APK (${response.status}).`);
    }

    return parseAndroidRelease(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}
