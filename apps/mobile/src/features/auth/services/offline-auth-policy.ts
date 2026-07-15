export type OfflineAccessFailureCode =
  | 'not_synced'
  | 'inactive'
  | 'mobile_disabled'
  | 'credential_unavailable';

export type OfflineAccessCandidate = {
  active: boolean;
  mobileEnabled: boolean;
  deletedAt: string | null;
  credentialAlgorithm: string | null;
  credentialSalt: string | null;
  credentialVerifier: string | null;
};

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function classifyOfflineAccess(
  user: OfflineAccessCandidate | null,
): OfflineAccessFailureCode | null {
  if (!user) return 'not_synced';
  if (!user.active || user.deletedAt) return 'inactive';
  if (!user.mobileEnabled) return 'mobile_disabled';
  if (
    user.credentialAlgorithm !== 'bcrypt-hmac-sha256' ||
    !user.credentialSalt ||
    !user.credentialVerifier
  ) {
    return 'credential_unavailable';
  }
  return null;
}
