const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { MobileDeviceAdminController } = require('../src/mobile-device/mobile-device-admin.controller');
const { MobileDeviceAdminService } = require('../src/mobile-device/mobile-device-admin.service');
const { mobileDeviceAdminOpenApi } = require('../scripts/mobile-device-admin-openapi.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const request = require('supertest');

const permissions = ['mobile-devices:consultar', 'mobile-devices:administrar', 'mobile-device-sessions:revogar', 'mobile-device-audit:consultar', 'mobile:provisionarDispositivo'];
const secret = 'synthetic-credential-must-never-be-returned';

async function seed(prisma) {
  const seeded = await seedUsers(prisma, ['admin', 'reader', 'operator', 'session', 'auditor', 'legacy', 'denied', 'inactive', 'globalReader']);
  await prisma.store.createMany({ data: [1, 2, 3].map((id) => ({ id, storeName: `Synthetic store ${id}`, cnpj: `fixture-${id}`, activeStatus: id !== 3 })) });
  for (const code of permissions) await prisma.permission.upsert({ where: { code }, create: { code, label: code, active: true }, update: { active: true } });
  const grant = async (role, code, storeId) => {
    const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
    await prisma.userPermission.create({ data: { userId: seeded.users[role].id, permissionId: permission.id, storeId } });
  };
  for (const code of permissions) await grant('admin', code, null);
  for (const [role, code] of [['reader', permissions[0]], ['operator', permissions[1]], ['session', permissions[2]], ['auditor', permissions[3]], ['legacy', permissions[4]]]) await grant(role, code, 1);
  await grant('globalReader', permissions[0], null);
  const devices = {};
  for (const [name, storeIds, status] of [['local', [1], 'ACTIVE'], ['mixed', [1, 2], 'ACTIVE'], ['remote', [2], 'ACTIVE'], ['blocked', [1], 'BLOCKED'], ['revoked', [1], 'REVOKED'], ['orphan', [], 'ACTIVE']]) {
    devices[name] = await prisma.mobileDevice.create({ data: {
      installationId: randomUUID(), name: `Fixture ${name}`, platform: 'android', status,
      provisionedByUserId: name === 'mixed' ? seeded.users.admin.id : null,
      registrationKeyHash: secret, revokedAt: status === 'REVOKED' ? new Date() : null,
      stores: { create: storeIds.map((storeId) => ({ storeId })) },
    } });
  }
  return { ...seeded, devices };
}

test('Mobile administration HTTP contracts, real authorization scope, atomic mutations and safe audit on PostgreSQL 16', { timeout: 180000 }, async (t) => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({ controllers: [MobileDeviceAdminController], providers: [MobileDeviceAdminService], seed });
      try {
        const { prisma, devices, users } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await mobileDeviceAdminOpenApi());
        const tokens = {};
        const checked = async (method, route, actual, status, role, body) => {
          let operation = http[method]('/api/mobile'+actual);
          if (role) operation = operation.auth(tokens[role] ?? role, { type: 'bearer' });
          if (body !== undefined) operation = operation.send(body);
          const response = await operation.expect(status);
          validate(method, '/api/mobile'+route, response);
          assert(!JSON.stringify(response.body).includes(secret), 'Credential material escaped the response boundary');
          return response.body;
        };
        const mutation = (operation, device, status, role, body) => checked('post', `/devices/{id}/${operation}`, `/devices/${device.id}/${operation}`, status, role, body);
        const stores = (device, status, role, body) => checked('patch', '/devices/{id}/stores', `/devices/${device.id}/stores`, status, role, body);
        const deviceState = (device) => prisma.mobileDevice.findUniqueOrThrow({ where: { id: device.id }, include: { stores: { orderBy: { storeId: 'asc' } }, refreshTokens: true, auditEvents: true } });
        const credential = (device) => prisma.mobileDeviceRefreshToken.create({ data: { deviceId: device.id, tokenHash: secret+randomUUID(), familyId: randomUUID(), expiresAt: new Date(Date.now()+86400000) } });
        const auditPath = (device, extra = '') => `/device-audit-events?deviceId=${device.id}&initialDate=${new Date().toISOString().slice(0,10)}&finalDate=${new Date().toISOString().slice(0,10)}${extra}`;

        await t.test('requires real login, active users and the permission for every operation', async () => {
          for (const role of Object.keys(users).filter((r) => r !== 'inactive')) {
            const response = await http.post('/api/auth/login').send({ email: users[role].email, password: system.password }).expect(201);
            tokens[role] = response.body.accessToken;
          }
          await http.post('/api/auth/login').send({ email: users.inactive.email, password: system.password }).expect(401);
          const before = await deviceState(devices.local);
          for (const [method, route, actual] of [
            ['get', '/devices', '/devices'], ['get', '/devices/{id}', `/devices/${devices.local.id}`],
            ['patch', '/devices/{id}/stores', `/devices/${devices.local.id}/stores`],
            ...['revoke', 'authorize', 'sessions/revoke'].map((action) => ['post', `/devices/{id}/${action}`, `/devices/${devices.local.id}/${action}`]),
            ['get', '/device-audit-events', auditPath(devices.local)],
          ]) {
            await checked(method, route, actual, 401);
            await checked(method, route, actual, 403, 'denied');
          }
          await checked('get', '/devices', '/devices', 401, 'invalid.jwt.value');
          await prisma.user.update({ where: { id: users.denied.id }, data: { activeStatus: false } });
          await checked('get', '/devices', '/devices', 401, 'denied');
          assert.deepEqual(await deviceState(devices.local), before);
        });

        await t.test('requires coverage of every store and does not disclose hidden or orphan devices', async () => {
          const list = await checked('get', '/devices', '/devices?sortBy=name&sortDirection=asc&pageSize=2', 200, 'reader');
          assert.deepEqual([list.total, list.page, list.pageSize, list.totalPages], [3, 1, 2, 2]);
          assert.deepEqual(list.items.map((d) => d.name), ['Fixture blocked', 'Fixture local']);
          assert(list.items.every((d) => !Object.hasOwn(d, 'installationId') && !Object.hasOwn(d, 'registrationKeyHash')));
          assert.equal(list.items[1].installationIdMasked, `${devices.local.installationId.slice(0,8)}…${devices.local.installationId.slice(-4)}`);
          const detail = await checked('get', '/devices/{id}', `/devices/${devices.local.id}`, 200, 'reader');
          assert.equal(detail.installationId, devices.local.installationId);
          assert.deepEqual(detail.administration, { canAdminister: false, canRevokeSessions: false });
          assert.equal(detail.provisionedBy, null);
          assert.equal(detail.credentials.total, 0);
          const absent = await checked('get', '/devices/{id}', `/devices/${randomUUID()}`, 404, 'reader');
          for (const device of [devices.mixed, devices.remote, devices.orphan]) {
            assert.deepEqual(await checked('get', '/devices/{id}', `/devices/${device.id}`, 404, 'reader'), absent);
            await mutation('revoke', device, 404, 'operator', {});
          }
          assert.equal((await checked('get', '/devices', '/devices', 200, 'globalReader')).total, 6);
          await checked('get', '/devices/{id}', `/devices/${devices.orphan.id}`, 200, 'globalReader');
          const provisioned = await checked('get', '/devices/{id}', `/devices/${devices.mixed.id}`, 200, 'globalReader');
          assert.deepEqual(provisioned.provisionedBy, { id: users.admin.id, name: users.admin.name });
          await checked('get', '/devices', '/devices?storeIds=1,2', 403, 'reader');
          await checked('get', '/devices/{id}', `/devices/${devices.local.id}`, 403, 'operator');
          const filtered = await checked('get', '/devices', '/devices?name=%20LOCAL%20&storeIds=1,1&page=1', 200, 'reader');
          assert.deepEqual(filtered.items.map((d) => d.id), [devices.local.id]);
          assert.equal((await checked('get', '/devices', '/devices?storeIds=not-a-store', 200, 'reader')).total, 3);
        });

        await t.test('validates UUIDs, pagination, dates and action inputs before persistence', async () => {
          const before = await deviceState(devices.local);
          for (const query of ['page=0', 'pageSize=101', 'status=UNKNOWN', 'sortBy=password', 'identifier=invalid', 'lastSeenFrom=2026-11-14&lastSeenTo=2026-11-13']) await checked('get', '/devices', '/devices?'+query, 400, 'reader');
          await checked('get', '/devices/{id}', '/devices/not-a-uuid', 400, 'reader');
          for (const body of [{ storeIds: [], reason: 'Invalid stores' }, { storeIds: [1], reason: 'x' }, { storeIds: [1], reason: 'Control\u0000character' }, { storeIds: [1], reason: 'Reviewed', expectedAuthorizationRevision: 0 }]) await stores(devices.local, 400, 'operator', body);
          await mutation('authorize', devices.revoked, 400, 'operator', { reason: 'Reviewed', expectedStatus: 'ACTIVE' });
          await mutation('sessions/revoke', devices.local, 400, 'session', {});
          await stores(devices.local, 403, 'operator', { storeIds: [1, 2], reason: 'Outside scope' });
          await stores(devices.local, 400, 'admin', { storeIds: [3], reason: 'Inactive store' });
          await stores(devices.local, 400, 'admin', { storeIds: [999], reason: 'Missing store' });
          assert.deepEqual(await deviceState(devices.local), before);
        });

        await t.test('normalizes store changes, ignores unknown fields and detects stale revisions without partial writes', async () => {
          const result = await stores(devices.local, 200, 'operator', { storeIds: [1, 1], reason: 'Equivalent stores', expectedAuthorizationRevision: 1, tokenVersion: 999 });
          assert.equal(result.changed, false); // Global whitelist runs before the controller's stricter pipe.
          assert.equal((await deviceState(devices.local)).tokenVersion, 1);
          const moved = await stores(devices.local, 200, 'admin', { storeIds: ['2', 1, 2], reason: '  Approved transfer  ', expectedAuthorizationRevision: '1' });
          assert.deepEqual([moved.changed, moved.authorizationRevision], [true, 2]);
          const beforeConflict = await deviceState(devices.local);
          assert.deepEqual(beforeConflict.stores.map((s) => s.storeId), [1, 2]);
          assert.equal(beforeConflict.auditEvents[0].details.reason, 'Approved transfer');
          const conflict = await stores(devices.local, 409, 'admin', { storeIds: [1], reason: 'Stale update', expectedAuthorizationRevision: 1 });
          assert.equal(conflict.code, 'device_authorization_revision_conflict');
          assert.equal(conflict.currentAuthorizationRevision, 2);
          assert.deepEqual(await deviceState(devices.local), beforeConflict);
          await checked('get', '/devices/{id}', `/devices/${devices.local.id}`, 404, 'reader');
          await stores(devices.local, 200, 'admin', { storeIds: [1], reason: 'Restore scope', expectedAuthorizationRevision: 2 });
        });

        await t.test('revokes credentials atomically, preserves legacy empty bodies and makes repeats idempotent', async () => {
          const token = await credential(devices.local);
          const before = await deviceState(devices.local);
          const result = await mutation('revoke', devices.local, 200, 'legacy');
          assert.deepEqual([result.status, result.changed, result.authorizationRevision], ['REVOKED', true, before.authorizationRevision+1]);
          const revoked = await deviceState(devices.local);
          assert.equal(revoked.tokenVersion, before.tokenVersion+1);
          assert(revoked.refreshTokens.find((r) => r.id === token.id).revokedAt);
          assert.equal(revoked.auditEvents.find((a) => a.eventType === 'device_revoked').details.reason, 'Revogação solicitada pelo fluxo legado de provisionamento.');
          assert.equal((await mutation('revoke', devices.local, 200, 'legacy', { expectedAuthorizationRevision: 1 })).changed, false);
          assert.deepEqual(await deviceState(devices.local), revoked);
          const conflict = await mutation('revoke', devices.blocked, 409, 'legacy', {});
          assert.equal(conflict.code, 'blocked_device_requires_explicit_authorization');
          const stale = await mutation('authorize', devices.local, 409, 'operator', { reason: 'Reviewed', expectedStatus: 'BLOCKED' });
          assert.equal(stale.code, 'device_status_conflict');
          assert.equal(stale.currentStatus, 'REVOKED');
          const authorized = await mutation('authorize', devices.local, 200, 'operator', { reason: 'Reviewed', expectedStatus: 'REVOKED', expectedAuthorizationRevision: result.authorizationRevision });
          assert.deepEqual([authorized.status, authorized.revokedAt, authorized.authorizationRevision], ['ACTIVE', null, result.authorizationRevision+1]);
          assert.equal((await mutation('authorize', devices.local, 200, 'operator', { reason: 'Repeated', expectedStatus: 'REVOKED', expectedAuthorizationRevision: 1 })).changed, false);
          const unblocked = await mutation('authorize', devices.blocked, 200, 'operator', { reason: 'Incident reviewed', expectedStatus: 'BLOCKED', expectedAuthorizationRevision: 1 });
          assert.equal(unblocked.status, 'ACTIVE');
          assert((await deviceState(devices.blocked)).auditEvents.some((a) => a.eventType === 'blocked_device_authorized'));
        });

        await t.test('requires the separate session permission and preserves authorization revision on session revocation', async () => {
          await credential(devices.local);
          const before = await deviceState(devices.local);
          await mutation('sessions/revoke', devices.local, 403, 'operator', { reason: 'No session permission' });
          const detail = await checked('get', '/devices/{id}', `/devices/${devices.local.id}`, 200, 'admin');
          assert.equal(detail.credentials.active, 1);
          assert.deepEqual(detail.administration, { canAdminister: true, canRevokeSessions: true });
          const result = await mutation('sessions/revoke', devices.local, 200, 'session', { reason: 'End sessions', expectedAuthorizationRevision: before.authorizationRevision });
          assert.deepEqual([result.status, result.changed, result.authorizationRevision], ['ACTIVE', true, before.authorizationRevision]);
          const after = await deviceState(devices.local);
          assert.equal(after.tokenVersion, before.tokenVersion+1);
          assert.equal(after.refreshTokens.filter((r) => !r.revokedAt).length, 0);
          assert.equal((await mutation('sessions/revoke', devices.local, 200, 'session', { reason: 'Repeated' })).changed, false);
          assert.deepEqual(await deviceState(devices.local), after);
          assert.equal((await mutation('sessions/revoke', devices.revoked, 409, 'session', { reason: 'Not active' })).code, 'device_not_active');
        });

        await t.test('rolls back the store mutation if audit persistence fails, then retries successfully', async () => {
          const before = await deviceState(devices.local);
          await fixture.client.query(`ALTER TABLE "MobileDeviceAuditEvent" ADD CONSTRAINT fixture_audit_failure CHECK ("eventType" <> 'device_stores_updated') NOT VALID`);
          const errorLog = console.error;
          try {
            console.error = () => {}; // Expected synthetic SQL failure, never print the driver payload.
            await stores(devices.local, 500, 'admin', { storeIds: [2], reason: 'Rollback probe', expectedAuthorizationRevision: before.authorizationRevision });
          } finally {
            console.error = errorLog;
            await fixture.client.query('ALTER TABLE "MobileDeviceAuditEvent" DROP CONSTRAINT fixture_audit_failure');
          }
          assert.deepEqual(await deviceState(devices.local), before);
          assert.equal((await stores(devices.local, 200, 'admin', { storeIds: [2], reason: 'Retry probe', expectedAuthorizationRevision: before.authorizationRevision })).changed, true);
          await stores(devices.local, 200, 'admin', { storeIds: [1], reason: 'Restore audit scope' });
        });

        await t.test('requires a bounded audit period and returns only allowlisted metadata and visible store ids', async () => {
          await prisma.mobileDeviceAuditEvent.createMany({ data: [
            { deviceId: devices.local.id, eventType: 'device_automatically_registered', details: { platform: 'android', storeIds: [1,2], token: secret, password: secret } },
            { deviceId: devices.local.id, eventType: 'refresh_token_rotated', details: { tokenHash: secret, familyId: randomUUID() } },
            { deviceId: devices.local.id, eventType: 'unknown_future_event', details: { private: secret } },
          ] });
          await checked('get', '/device-audit-events', auditPath(devices.local), 403, 'reader');
          await checked('get', '/device-audit-events', auditPath(devices.mixed), 404, 'auditor');
          for (const query of [`deviceId=${devices.local.id}`, `deviceId=${devices.local.id}&initialDate=2026-01-01&finalDate=2026-04-01`, `deviceId=${devices.local.id}&initialDate=2026-11-14&finalDate=2026-11-13`, `deviceId=invalid&initialDate=2026-11-13&finalDate=2026-11-13`]) await checked('get', '/device-audit-events', '/device-audit-events?'+query, 400, 'auditor');
          const list = await checked('get', '/device-audit-events', auditPath(devices.local, '&pageSize=100&sortDirection=asc'), 200, 'auditor');
          assert.equal(list.total, (await deviceState(devices.local)).auditEvents.length);
          const registration = list.items.find((a) => a.eventType === 'device_automatically_registered');
          assert.deepEqual(registration.metadata, { platform: 'android', storeIds: [1] });
          assert.equal(registration.actor, null);
          for (const type of ['refresh_token_rotated', 'unknown_future_event']) assert.deepEqual(list.items.find((a) => a.eventType === type).metadata, {});
          const filtered = await checked('get', '/device-audit-events', auditPath(devices.local, '&eventType=device_sessions_revoked&pageSize=1'), 200, 'auditor');
          assert.deepEqual([filtered.total, filtered.items.length, filtered.items[0].actor.id], [1, 1, users.session.id]);
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
