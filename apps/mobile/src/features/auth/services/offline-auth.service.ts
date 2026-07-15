import {
  getOfflineLoginAttempt,
  recordLocalAuthAudit,
  recordOfflineLoginFailure,
  resetOfflineLoginAttempts,
  setLastDeviceOperator,
} from '@/src/database/repositories';
import { getUserByIdentifier } from '@/src/features/auth/data/auth-db';
import {
  computeOfflineBlockMs,
  verifyDeviceBoundPassword,
} from '@/src/features/auth/data/password-hash';
import type { LocalAuthUser } from '@/src/features/auth/types';
import { getDeviceVerifierSecret } from '@/src/features/device-auth/services/device-credential.service';
import { decryptOfflineCredentialVerifier } from '@/src/features/auth/data/offline-credential-crypto';
import {
  classifyOfflineAccess,
  normalizeUsername,
  type OfflineAccessFailureCode,
} from '@/src/features/auth/services/offline-auth-policy';

const accessMessages: Record<OfflineAccessFailureCode, string> = {
  not_synced: 'Este usuário ainda não foi sincronizado neste dispositivo.',
  inactive: 'O acesso deste usuário está inativo.',
  mobile_disabled: 'Este usuário não possui acesso ao aplicativo mobile.',
  credential_unavailable: 'Este usuário ainda não possui credencial offline neste dispositivo.',
};

export class OfflineAuthenticationError extends Error {
  constructor(
    public readonly code:
      | 'blocked'
      | 'not_synced'
      | 'inactive'
      | 'mobile_disabled'
      | 'credential_unavailable'
      | 'invalid_password',
    message: string,
  ) {
    super(message);
    this.name = 'OfflineAuthenticationError';
  }
}

export async function authenticateOffline(
  identifier: string,
  password: string,
): Promise<LocalAuthUser> {
  const normalizedUsername = normalizeUsername(identifier);
  const attempt = await getOfflineLoginAttempt(normalizedUsername);
  const blockedUntilMs = attempt?.blocked_until
    ? new Date(attempt.blocked_until).getTime()
    : 0;
  if (blockedUntilMs > Date.now()) {
    throw new OfflineAuthenticationError(
      'blocked',
      'Muitas tentativas inválidas. Aguarde alguns minutos antes de tentar novamente.',
    );
  }

  const user = await getUserByIdentifier(normalizedUsername);
  const accessFailure = classifyOfflineAccess(user);
  if (accessFailure === 'not_synced') {
    await registerFailure(normalizedUsername, attempt?.failed_attempts ?? 0, null);
  }
  if (accessFailure || !user) {
    throw new OfflineAuthenticationError(
      accessFailure ?? 'not_synced',
      accessMessages[accessFailure ?? 'not_synced'],
    );
  }

  const verifierKey = await getDeviceVerifierSecret();
  let expectedVerifier: string;
  try {
    expectedVerifier = decryptOfflineCredentialVerifier(
      user.credentialVerifier!,
      verifierKey,
    );
  } catch {
    throw new OfflineAuthenticationError(
      'credential_unavailable',
      'A credencial offline deste usuário precisa ser sincronizada novamente.',
    );
  }
  const valid = await verifyDeviceBoundPassword({
    password,
    bcryptSalt: user.credentialSalt!,
    verifierKeyBase64: verifierKey,
    expectedVerifierBase64: expectedVerifier,
  });
  if (!valid) {
    await registerFailure(normalizedUsername, attempt?.failed_attempts ?? 0, user.id);
    throw new OfflineAuthenticationError('invalid_password', 'Senha inválida.');
  }

  await resetOfflineLoginAttempts(normalizedUsername);
  await setLastDeviceOperator(user.id);
  await recordLocalAuthAudit({ eventType: 'offline_login_succeeded', userId: user.id });
  return user;
}

async function registerFailure(
  normalizedUsername: string,
  previousFailures: number,
  userId: number | null,
): Promise<void> {
  const failedAttempts = previousFailures + 1;
  const failedAt = new Date().toISOString();
  const blockMs = computeOfflineBlockMs(failedAttempts);
  await recordOfflineLoginFailure({
    normalizedUsername,
    failedAttempts,
    failedAt,
    blockedUntil: blockMs > 0 ? new Date(Date.now() + blockMs).toISOString() : null,
  });
  await recordLocalAuthAudit({
    eventType: 'offline_login_failed',
    userId,
    details: { failedAttempts, blocked: blockMs > 0 },
  });
}
