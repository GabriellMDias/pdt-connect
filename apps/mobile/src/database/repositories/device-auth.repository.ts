import * as Crypto from 'expo-crypto';
import type {
  DatabaseExecutor,
  DeviceAuthStateRow,
  DeviceAuthStatus,
  OfflineLoginAttemptRow,
} from '@/src/database/types';
import { getReadyDatabase } from '@/src/database/repositories/shared';

async function resolveExecutor(db?: DatabaseExecutor): Promise<DatabaseExecutor> {
  return db ?? (await getReadyDatabase());
}

export async function ensureDeviceAuthState(
  installationId: string,
  db?: DatabaseExecutor,
): Promise<DeviceAuthStateRow> {
  const executor = await resolveExecutor(db);
  const now = new Date().toISOString();
  await executor.runAsync(
    `
      INSERT INTO device_auth_state (
        id, installation_id, status, authorization_revision, updated_at
      ) VALUES (1, ?, 'NOT_PROVISIONED', 0, ?)
      ON CONFLICT(id) DO UPDATE SET
        installation_id = CASE
          WHEN device_auth_state.installation_id = '' THEN excluded.installation_id
          ELSE device_auth_state.installation_id
        END,
        updated_at = CASE
          WHEN device_auth_state.installation_id = '' THEN excluded.updated_at
          ELSE device_auth_state.updated_at
        END
    `,
    [installationId, now],
  );
  const row = await getDeviceAuthState(executor);
  if (!row) throw new Error('Não foi possível inicializar a identidade da instalação.');
  return row;
}

export async function getDeviceAuthState(
  db?: DatabaseExecutor,
): Promise<DeviceAuthStateRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<DeviceAuthStateRow>(
    'SELECT * FROM device_auth_state WHERE id = 1 LIMIT 1',
  );
}

export async function saveProvisionedDeviceState(input: {
  deviceId: string;
  installationId: string;
  provisionedAt: string;
  authorizationRevision: number;
}): Promise<void> {
  const db = await getReadyDatabase();
  await db.runAsync(
    `
      INSERT INTO device_auth_state (
        id, device_id, installation_id, status, provisioned_at,
        authorization_revision, updated_at
      ) VALUES (1, ?, ?, 'ACTIVE', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        device_id = excluded.device_id,
        installation_id = excluded.installation_id,
        status = 'ACTIVE',
        provisioned_at = excluded.provisioned_at,
        authorization_revision = excluded.authorization_revision,
        last_bootstrap_cursor = NULL,
        updated_at = excluded.updated_at
    `,
    [
      input.deviceId,
      input.installationId,
      input.provisionedAt,
      input.authorizationRevision,
      input.provisionedAt,
    ],
  );
}

export async function updateDeviceAuthStatus(
  status: DeviceAuthStatus,
  updatedAt = new Date().toISOString(),
): Promise<void> {
  const db = await getReadyDatabase();
  await db.runAsync(
    'UPDATE device_auth_state SET status = ?, updated_at = ? WHERE id = 1',
    [status, updatedAt],
  );
}

export async function updateDeviceBootstrapState(input: {
  cursor: string;
  authorizationRevision: number;
  syncedAt: string;
  db?: DatabaseExecutor;
}): Promise<void> {
  const executor = await resolveExecutor(input.db);
  await executor.runAsync(
    `
      UPDATE device_auth_state
      SET
        status = 'ACTIVE',
        authorization_revision = ?,
        last_bootstrap_cursor = ?,
        last_sync_at = ?,
        updated_at = ?
      WHERE id = 1
    `,
    [input.authorizationRevision, input.cursor, input.syncedAt, input.syncedAt],
  );
}

export async function setLastDeviceOperator(userId: number): Promise<void> {
  const db = await getReadyDatabase();
  await db.runAsync(
    'UPDATE device_auth_state SET last_operator_user_id = ?, updated_at = ? WHERE id = 1',
    [userId, new Date().toISOString()],
  );
}

export async function getOfflineLoginAttempt(
  normalizedUsername: string,
  db?: DatabaseExecutor,
): Promise<OfflineLoginAttemptRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<OfflineLoginAttemptRow>(
    'SELECT * FROM offline_login_attempts WHERE normalized_username = ? LIMIT 1',
    [normalizedUsername],
  );
}

export async function recordOfflineLoginFailure(input: {
  normalizedUsername: string;
  failedAttempts: number;
  failedAt: string;
  blockedUntil: string | null;
}): Promise<void> {
  const db = await getReadyDatabase();
  await db.runAsync(
    `
      INSERT INTO offline_login_attempts (
        normalized_username, failed_attempts, last_failed_at, blocked_until, updated_at
      ) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(normalized_username) DO UPDATE SET
        failed_attempts = excluded.failed_attempts,
        last_failed_at = excluded.last_failed_at,
        blocked_until = excluded.blocked_until,
        updated_at = excluded.updated_at
    `,
    [
      input.normalizedUsername,
      input.failedAttempts,
      input.failedAt,
      input.blockedUntil,
      input.failedAt,
    ],
  );
}

export async function resetOfflineLoginAttempts(normalizedUsername: string): Promise<void> {
  const db = await getReadyDatabase();
  await db.runAsync('DELETE FROM offline_login_attempts WHERE normalized_username = ?', [
    normalizedUsername,
  ]);
}

export async function recordLocalAuthAudit(input: {
  eventType: string;
  userId?: number | null;
  details?: Record<string, unknown> | null;
}): Promise<void> {
  const db = await getReadyDatabase();
  await db.runAsync(
    `
      INSERT INTO auth_audit_events (
        id, event_type, user_id, details_json, created_at, synced_at
      ) VALUES (?, ?, ?, ?, ?, NULL)
    `,
    [
      Crypto.randomUUID(),
      input.eventType,
      input.userId ?? null,
      input.details ? JSON.stringify(input.details) : null,
      new Date().toISOString(),
    ],
  );
}
