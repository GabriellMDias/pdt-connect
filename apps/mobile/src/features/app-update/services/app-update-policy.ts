import type { AndroidReleaseMetadata, InstalledAndroidVersion } from '../types';

export function parseAndroidRelease(payload: Partial<AndroidReleaseMetadata> | null): AndroidReleaseMetadata {
  if (
    typeof payload?.versionName !== 'string' || !payload.versionName.trim() ||
    typeof payload.downloadUrl !== 'string' || !payload.downloadUrl.trim() ||
    typeof payload.required !== 'boolean'
  ) {
    throw new Error('Os dados da atualização estão incompletos. Tente novamente.');
  }

  return {
    platform: 'android',
    versionName: payload.versionName,
    buildNumber: Number(payload.buildNumber ?? 0),
    required: payload.required,
    publishedAt: payload.publishedAt ? String(payload.publishedAt) : null,
    changelog: payload.changelog ? String(payload.changelog) : null,
    downloadUrl: payload.downloadUrl,
    sha256: typeof payload.sha256 === 'string' ? payload.sha256 : '',
    fileSizeBytes: typeof payload.fileSizeBytes === 'number' ? payload.fileSizeBytes : 0,
  };
}

function compareSemver(left: string, right: string): number {
  const leftParts = left.split('.').map((part) => Number(part) || 0);
  const rightParts = right.split('.').map((part) => Number(part) || 0);
  const maxLength = Math.max(leftParts.length, rightParts.length);

  for (let index = 0; index < maxLength; index += 1) {
    const a = leftParts[index] ?? 0;
    const b = rightParts[index] ?? 0;
    if (a > b) return 1;
    if (a < b) return -1;
  }

  return 0;
}

export function hasAndroidUpdateAvailable(
  installed: InstalledAndroidVersion,
  latest: AndroidReleaseMetadata,
): boolean {
  if (latest.buildNumber > 0 && installed.buildNumber > 0) {
    return latest.buildNumber > installed.buildNumber;
  }

  return compareSemver(latest.versionName, installed.versionName) > 0;
}

export function resolveUpdateRetry(
  installed: InstalledAndroidVersion,
  offered: AndroidReleaseMetadata,
  current: AndroidReleaseMetadata | null,
) {
  if (!current || !hasAndroidUpdateAvailable(installed, current)) {
    return { action: 'dismiss' } as const;
  }

  const sameRelease =
    offered.buildNumber === current.buildNumber &&
    offered.versionName === current.versionName &&
    offered.sha256.toLowerCase() === current.sha256.toLowerCase() &&
    offered.fileSizeBytes === current.fileSizeBytes &&
    offered.required === current.required &&
    offered.publishedAt === current.publishedAt &&
    offered.changelog === current.changelog;
  return { action: sameRelease ? 'download' : 'confirm', release: current } as const;
}
