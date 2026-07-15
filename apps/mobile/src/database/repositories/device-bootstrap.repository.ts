import { runInTransaction } from '@/src/database/client';
import * as Crypto from 'expo-crypto';
import { upsertAuthUser } from '@/src/database/repositories/auth.repository';
import {
  replaceMasterStores,
  replaceUserPermissionScopes,
  upsertAuthUserContext,
} from '@/src/database/repositories/master-data.repository';
import { getReadyDatabase } from '@/src/database/repositories/shared';
import type {
  MasterStoreUpsertInput,
  UserPermissionScopeUpsertInput,
} from '@/src/database/types';
import {
  USERS_LAST_SYNCED_AT_META_KEY,
  USERS_SYNCED_META_KEY,
  USERS_SYNC_VERSION_META_KEY,
} from '@/src/features/auth/constants';
import type { RemoteDeviceBootstrap } from '@/src/features/device-auth/types';
import { bootstrapMetaKeys } from '@/src/features/bootstrap/constants';
import { encryptOfflineCredentialVerifier } from '@/src/features/auth/data/offline-credential-crypto';

async function setMetaInTransaction(
  key: string,
  value: string,
  updatedAt: string,
  db: import('@/src/database/types').DatabaseExecutor,
): Promise<void> {
  await db.runAsync(
    `
      INSERT INTO app_meta (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `,
    [key, value, updatedAt],
  );
}

export async function applyDeviceBootstrapTransactionally(
  payload: RemoteDeviceBootstrap,
  verifierKey: string,
): Promise<void> {
  const protectedVerifiers = new Map<number, string>();
  if (payload.replaceAll) {
    const encrypted = await Promise.all(
      payload.users.map(async (user) => [
        user.id,
        encryptOfflineCredentialVerifier(
          user.offlineCredential.verifier,
          verifierKey,
          await Crypto.getRandomBytesAsync(12),
        ),
      ] as const),
    );
    for (const [userId, verifier] of encrypted) {
      protectedVerifiers.set(userId, verifier);
    }
  }

  const db = await getReadyDatabase();

  await runInTransaction(db, async (transaction) => {
    if (payload.replaceAll) {
      await transaction.runAsync(
        `
          UPDATE auth_users
          SET
            active = 0,
            mobile_enabled = 0,
            deleted_at = ?,
            updated_at = ?,
            synced_at = ?
        `,
        [payload.syncedAt, payload.syncedAt, payload.syncedAt],
      );
      await transaction.runAsync('DELETE FROM user_permission_scopes');
      await transaction.runAsync('DELETE FROM auth_user_contexts');

      const stores: MasterStoreUpsertInput[] = payload.stores.map((store) => ({
        id: Number(store.id),
        description: String(store.description ?? '').trim(),
        storeName: String(store.storeName ?? store.description ?? '').trim(),
        cnpj: store.cnpj ? String(store.cnpj).trim() : null,
        activeStatus: Boolean(store.activeStatus),
        syncedAt: payload.syncedAt,
        updatedAt: payload.syncedAt,
      }));
      await replaceMasterStores(stores, transaction);

      for (const user of payload.users) {
        await upsertAuthUser(
          {
            id: user.id,
            name: user.name,
            email: user.email || null,
            login: user.username,
            loginNormalized: user.normalizedUsername,
            permissionsJson: JSON.stringify(
              user.permissions.map((permission) => ({ code: permission.code })),
            ),
            active: user.active,
            mobileEnabled: user.mobileEnabled,
            credentialVersion: String(user.credentialVersion),
            credentialAlgorithm: user.offlineCredential.algorithm,
            credentialParameters: JSON.stringify(user.offlineCredential.parameters),
            credentialSalt: user.offlineCredential.salt,
            credentialVerifier: protectedVerifiers.get(user.id) ?? null,
            credentialUpdatedAt: user.credentialUpdatedAt,
            deletedAt: null,
            updatedAt: user.credentialUpdatedAt || payload.syncedAt,
            syncedAt: payload.syncedAt,
          },
          transaction,
        );

        await upsertAuthUserContext(
          {
            userId: user.id,
            name: user.name,
            email: user.email || null,
            activeStatus: user.active,
            notifyCostCenterType: false,
            codigoUsuarioVrMaster: user.codigoUsuarioVrMaster,
            syncedAt: payload.syncedAt,
            updatedAt: payload.syncedAt,
          },
          transaction,
        );

        const scopes: UserPermissionScopeUpsertInput[] = user.permissions.flatMap(
          (permission): UserPermissionScopeUpsertInput[] => {
            const base = {
              userId: user.id,
              permissionCode: permission.code,
              permissionGroupPath: permission.groupPath ?? null,
              useStorePermission: permission.useStorePermission,
              syncedAt: payload.syncedAt,
              createdAt: payload.syncedAt,
              updatedAt: payload.syncedAt,
            };
            if (permission.global || permission.stores.length === 0) {
              return [{ ...base, globalAccess: permission.global, storeId: null }];
            }
            return permission.stores.map((storeId) => ({
              ...base,
              globalAccess: false,
              storeId,
            }));
          },
        );
        await replaceUserPermissionScopes(user.id, scopes, transaction);
        await setMetaInTransaction(bootstrapMetaKeys.ready(user.id), '1', payload.syncedAt, transaction);
        await setMetaInTransaction(
          bootstrapMetaKeys.lastPreparedAt(user.id),
          payload.syncedAt,
          payload.syncedAt,
          transaction,
        );
        await setMetaInTransaction(
          bootstrapMetaKeys.lastErrorKind(user.id),
          '',
          payload.syncedAt,
          transaction,
        );
        await setMetaInTransaction(
          bootstrapMetaKeys.lastErrorMessage(user.id),
          '',
          payload.syncedAt,
          transaction,
        );
        await setMetaInTransaction(
          bootstrapMetaKeys.accountSyncedAt(user.id),
          payload.syncedAt,
          payload.syncedAt,
          transaction,
        );
        await setMetaInTransaction(
          bootstrapMetaKeys.storesSyncedAt(user.id),
          payload.syncedAt,
          payload.syncedAt,
          transaction,
        );
        await setMetaInTransaction(
          bootstrapMetaKeys.permissionsSyncedAt(user.id),
          payload.syncedAt,
          payload.syncedAt,
          transaction,
        );
      }
    }

    await transaction.runAsync(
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
      [
        payload.authorizationRevision,
        payload.cursor,
        payload.syncedAt,
        payload.syncedAt,
      ],
    );
    await setMetaInTransaction(USERS_SYNCED_META_KEY, '1', payload.syncedAt, transaction);
    await setMetaInTransaction(
      USERS_SYNC_VERSION_META_KEY,
      String(payload.bootstrapVersion),
      payload.syncedAt,
      transaction,
    );
    await setMetaInTransaction(
      USERS_LAST_SYNCED_AT_META_KEY,
      payload.syncedAt,
      payload.syncedAt,
      transaction,
    );
  });
}
