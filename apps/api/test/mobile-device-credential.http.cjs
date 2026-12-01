const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { MobileDeviceController } = require('../src/mobile-device/mobile-device.controller');
const { MobileDeviceService } = require('../src/mobile-device/mobile-device.service');
const { DeviceJwtStrategy } = require('../src/mobile-device/device-jwt.strategy');
const { DeviceRegistrationRateLimitGuard } = require('../src/mobile-device/device-registration-rate-limit.guard');
const { mobileDeviceCredentialOpenApi } = require('../scripts/mobile-device-credential-openapi.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { JwtService } = require('@nestjs/jwt');

const providers = [MobileDeviceService, DeviceJwtStrategy, DeviceRegistrationRateLimitGuard];
const seed = async (prisma) => {
  const users = await seedUsers(prisma, ['operator', 'denied']);
  await prisma.store.createMany({ data: [1, 2, 3].map((id) => ({
    id, cnpj: `fixture-${id}`, storeName: `Fixture store ${id}`, description: null, activeStatus: id !== 3,
  })) });
  const permission = await prisma.permission.findUniqueOrThrow({ where: { code: 'mobile:provisionarDispositivo' } });
  await prisma.userPermission.create({ data: { userId: users.users.operator.id, permissionId: permission.id, storeId: 1 } });
  return users;
};

test('Mobile registration and refresh lifecycle on HTTP with real Prisma, JWT and PostgreSQL', { timeout: 180000 }, async (t) => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const environment = {
      ...fixtureEnvironment(fixture),
      MOBILE_DEVICE_JWT_SECRET: undefined,
      MOBILE_DEVICE_AUTH_SECRET: 'synthetic-device-auth-root-only',
      MOBILE_DEVICE_AUTO_REGISTRATION_ENABLED: 'true',
      MOBILE_DEVICE_MAX_ACTIVE_DEVICES: '100',
      MOBILE_DEVICE_REGISTRATION_RATE_LIMIT: '1000',
      MOBILE_DEVICE_REGISTRATION_WINDOW_SECONDS: '900',
      MOBILE_MIN_APP_VERSION: '2.8.0',
    };
    await withEnvironment(environment, async () => {
      const system = await createAuthenticatedApplication({ controllers: [MobileDeviceController], providers, seed });
      const { prisma } = system;
      try {
        const validate = responseContract(await mobileDeviceCredentialOpenApi());
        const http = request(system.app.getHttpServer());
        const secrets = new Set();
        const payload = (extra = {}) => {
          const registrationKey = randomBytes(32).toString('base64');
          secrets.add(registrationKey);
          return { installationId: randomUUID(), deviceName: 'Fixture collector', platform: 'android',
            appVersion: '2.8.0', registrationKey, storeIds: [1], ...extra };
        };
        const checked = async (method, path, status, body, token, transport = http) => {
          let operation = transport[method]('/api/mobile/devices'+path);
          if (token) operation = operation.auth(token, { type: 'bearer' });
          if (body !== undefined) operation = operation.send(body);
          const response = await operation.expect(status);
          validate(method, '/api/mobile/devices'+path, response);
          if (status < 300 && method === 'post') {
            const fields = path === '/token'
              ? ['deviceAccessToken', 'deviceRefreshToken', 'expiresAt', 'authorizationRevision']
              : ['deviceId', 'deviceRefreshToken', 'deviceVerifierKey', 'authorizationRevision', 'provisionedAt'];
            assert.deepEqual(Object.keys(response.body).sort(), fields.sort());
            for (const field of ['deviceRefreshToken', 'deviceAccessToken', 'deviceVerifierKey']) {
              if (response.body[field]) secrets.add(response.body[field]);
            }
          }
          return response.body;
        };
        const register = (body) => checked('post', '/register', 201, body);
        const rotate = (credential, status = 201) => checked('post', '/token', status, { deviceRefreshToken: credential });
        const state = (id) => prisma.mobileDevice.findUniqueOrThrow({ where: { id },
          include: { stores: { orderBy: { storeId: 'asc' } }, refreshTokens: true, auditEvents: true } });
        const operatorTokens = {};
        for (const role of ['operator', 'denied']) {
          const login = await http.post('/api/auth/login').send({ email: system.users[role].email, password: system.password }).expect(201);
          operatorTokens[role] = login.body.accessToken;
        }

        await t.test('provisioning requires operator login, permission and the requested store scope', async () => {
          await checked('get', '/provision-options', 401);
          await checked('get', '/provision-options', 403, undefined, operatorTokens.denied);
          const stores = await checked('get', '/provision-options', 200, undefined, operatorTokens.operator);
          assert.deepEqual(stores.map((store) => store.id), [1]);
          assert.equal(stores[0].description, null);
          const input = payload();
          await checked('post', '/provision', 401, input);
          await checked('post', '/provision', 403, input, operatorTokens.denied);
          await checked('post', '/provision', 403, { ...input, storeIds: [1, 2] }, operatorTokens.operator);
          assert.equal(await prisma.mobileDevice.count(), 0);
          const issued = await checked('post', '/provision', 201, input, operatorTokens.operator);
          const saved = await state(issued.deviceId);
          assert.equal(saved.provisionedByUserId, system.users.operator.id);
          assert.equal(saved.registrationSource, 'user');
          assert.equal(saved.registrationKeyHash, null);
          assert.deepEqual(saved.stores.map((store) => store.storeId), [1]);
        });

        await t.test('public registration validates identifiers, binding bytes, active stores and minimum version', async () => {
          const before = await prisma.mobileDevice.count();
          await checked('post', '/register', 400, payload({ installationId: 'invalid' }));
          await checked('post', '/register', 400, payload({ deviceName: '' }));
          const shortKey = await checked('post', '/register', 400, payload({ registrationKey: Buffer.alloc(16).toString('base64') }));
          assert.equal(shortKey.code, 'invalid_device_registration_key');
          const store = await checked('post', '/register', 400, payload({ storeIds: [3] }));
          assert.equal(store.code, 'device_store_scope_unavailable');
          const version = await checked('post', '/register', 426, payload({ appVersion: '2.7.9' }));
          assert.equal(version.code, 'mobile_app_update_required');
          assert.equal(await prisma.mobileDevice.count(), before);
          const input = payload();
          delete input.storeIds;
          const issued = await register(input);
          assert.deepEqual((await state(issued.deviceId)).stores.map((store) => store.storeId), [1, 2]);
        });

        await t.test('reissue keeps the binding and store scope while invalidating old credentials', async () => {
          const input = payload();
          const initial = await register(input);
          const old = await rotate(initial.deviceRefreshToken);
          const before = await state(initial.deviceId);
          const reissued = await register({ ...input, storeIds: [2], deviceName: 'Attempted replacement name' });
          assert.equal(reissued.deviceId, initial.deviceId);
          assert.ok(reissued.deviceVerifierKey === initial.deviceVerifierKey, 'the verifier key remains stable for the device');
          const after = await state(initial.deviceId);
          assert.equal(after.tokenVersion, before.tokenVersion + 1);
          assert.equal(after.registrationKeyHash, before.registrationKeyHash);
          assert.equal(after.authorizationRevision, before.authorizationRevision);
          assert.equal(after.name, before.name);
          assert.deepEqual(after.stores, before.stores);
          assert.equal(after.refreshTokens.filter((token) => !token.revokedAt).length, 1);
          await checked('patch', '/me', 401, { name: 'Old access' }, old.deviceAccessToken);
          assert.equal((await rotate(old.deviceRefreshToken, 401)).code, 'device_refresh_invalid');
          assert.equal((await state(initial.deviceId)).status, 'ACTIVE');
          const current = await rotate(reissued.deviceRefreshToken);
          await checked('patch', '/me', 401, { name: 'Operator JWT' }, operatorTokens.operator);
          const renamed = await checked('patch', '/me', 200, { name: '  Renamed collector  ' }, current.deviceAccessToken);
          assert.deepEqual(Object.keys(renamed).sort(), ['changed', 'name', 'updatedAt']);
          assert.equal(renamed.name, 'Renamed collector');
          assert.equal(renamed.changed, true);
          const same = await checked('patch', '/me', 200, { name: renamed.name }, current.deviceAccessToken);
          assert.equal(same.changed, false);
          assert.equal(same.updatedAt, renamed.updatedAt);
          const jwt = system.app.get(JwtService);
          const claims = jwt.verify(current.deviceAccessToken);
          assert.equal(claims.typ, 'device');
          assert.equal(claims.exp - claims.iat, 900);
          assert.deepEqual(claims.scopes, ['mobile:sync', 'mobile:bootstrap', 'mobile:upload']);
          delete claims.exp;
          delete claims.iat;
          const expired = jwt.sign(claims, { expiresIn: -1 });
          await checked('patch', '/me', 401, { name: 'Expired JWT' }, expired);
          await checked('patch', '/me', 401, { name: 'Malformed JWT' }, 'invalid');
          assert.equal((await state(initial.deviceId)).auditEvents.filter((event) => event.eventType === 'device_name_updated').length, 1);
        });

        await t.test('binding mismatch and blocked or revoked installations refuse automatic registration', async () => {
          const input = payload();
          const issued = await register(input);
          const before = await state(issued.deviceId);
          const mismatch = await checked('post', '/register', 403, { ...input, registrationKey: randomBytes(32).toString('base64') });
          assert.equal(mismatch.code, 'device_registration_key_mismatch');
          assert.deepEqual((await state(issued.deviceId)).refreshTokens, before.refreshTokens);
          for (const status of ['BLOCKED', 'REVOKED']) {
            await prisma.mobileDevice.update({ where: { id: issued.deviceId }, data: { status } });
            const rejected = await checked('post', '/register', 403, input);
            assert.equal(rejected.code, status === 'BLOCKED' ? 'device_blocked' : 'device_revoked');
          }
          const audit = (await state(issued.deviceId)).auditEvents;
          assert.equal(audit.filter((event) => event.eventType === 'automatic_registration_rejected').length, 3);
        });

        await t.test('refresh rotation preserves its family and reusing the old token blocks the device', async () => {
          const issued = await register(payload());
          const rotated = await rotate(issued.deviceRefreshToken);
          const saved = await state(issued.deviceId);
          assert.equal(saved.refreshTokens.length, 2);
          const old = saved.refreshTokens.find((token) => token.rotatedAt);
          const next = saved.refreshTokens.find((token) => !token.rotatedAt);
          assert.equal(old.replacedByTokenId, next.id);
          assert.equal(old.familyId, next.familyId);
          assert.ok(rotated.deviceRefreshToken !== issued.deviceRefreshToken);
          assert.equal((await rotate(issued.deviceRefreshToken, 401)).code, 'device_refresh_reused');
          const blocked = await state(issued.deviceId);
          assert.equal(blocked.status, 'BLOCKED');
          assert.equal(blocked.tokenVersion, saved.tokenVersion + 1);
          assert.equal(blocked.authorizationRevision, saved.authorizationRevision + 1);
          assert.ok(blocked.refreshTokens.every((token) => token.revokedAt));
          assert.ok(blocked.refreshTokens.find((token) => token.id === old.id).reusedAt);
          assert.equal((await rotate(rotated.deviceRefreshToken, 401)).code, 'device_blocked');
          await checked('patch', '/me', 401, { name: 'Blocked device' }, rotated.deviceAccessToken);
        });

        await t.test('two simultaneous refresh requests issue one successor and block the reused family', async () => {
          const issued = await register(payload());
          let transactionOpen = false;
          let pending;
          let responses;
          try {
            await fixture.client.query('BEGIN');
            transactionOpen = true;
            await fixture.client.query('SELECT id FROM "MobileDeviceRefreshToken" WHERE "deviceId" = $1 FOR UPDATE', [issued.deviceId]);
            pending = Promise.all([1, 2].map(() => http.post('/api/mobile/devices/token')
              .send({ deviceRefreshToken: issued.deviceRefreshToken }).then((response) => response)));
            pending.catch(() => {});
            let waiters = 0;
            for (let attempt = 0; attempt < 80 && waiters < 2; attempt++) {
              // pg_stat_activity is cached within the transaction holding the row.
              await fixture.client.query('SELECT pg_stat_clear_snapshot()');
              const { rows: [row] } = await fixture.client.query(`
                SELECT COUNT(*)::int AS count FROM pg_stat_activity
                WHERE datname = current_database() AND usename = 'pdt_runtime'
                  AND query LIKE '%MobileDeviceRefreshToken%' AND query ILIKE '%UPDATE%'
                  AND cardinality(pg_blocking_pids(pid)) > 0
              `);
              waiters = row.count;
              if (waiters < 2) await delay(25);
            }
            assert.equal(waiters, 2, 'both HTTP requests reached the contested row before releasing the lock');
            await fixture.client.query('COMMIT');
            transactionOpen = false;
            responses = await pending;
          } finally {
            if (transactionOpen) await fixture.client.query('ROLLBACK');
            await Promise.allSettled([pending]);
          }
          assert.deepEqual(responses.map((response) => response.status).sort(), [201, 401]);
          for (const response of responses) validate('post', '/api/mobile/devices/token', response);
          const success = responses.find((response) => response.status === 201).body;
          secrets.add(success.deviceAccessToken);
          secrets.add(success.deviceRefreshToken);
          const blocked = await state(issued.deviceId);
          assert.equal(blocked.status, 'BLOCKED');
          assert.equal(blocked.refreshTokens.length, 2);
          assert.ok(blocked.refreshTokens.every((token) => token.revokedAt));
          assert.equal(blocked.auditEvents.filter((event) => event.eventType === 'refresh_token_rotated').length, 1);
          assert.equal(blocked.auditEvents.filter((event) => event.eventType === 'refresh_token_reuse_detected').length, 1);
          await checked('patch', '/me', 401, { name: 'Concurrent reuse' }, success.deviceAccessToken);
        });

        await t.test('expired refresh is revoked and credential material stays out of tables and audit', async () => {
          const issued = await register(payload());
          await prisma.mobileDeviceRefreshToken.updateMany({ where: { deviceId: issued.deviceId }, data: { expiresAt: new Date(0) } });
          assert.equal((await rotate(issued.deviceRefreshToken, 401)).code, 'device_refresh_expired');
          const saved = await state(issued.deviceId);
          assert.equal(saved.status, 'ACTIVE');
          assert.ok(saved.refreshTokens[0].revokedAt);
          const devices = await prisma.mobileDevice.findMany({ include: { refreshTokens: true, auditEvents: true } });
          const serialized = JSON.stringify(devices);
          for (const secret of secrets) assert.ok(!serialized.includes(secret), 'plaintext device material escaped into persisted state');
          assert.ok(devices.every((device) => device.refreshTokens.every((token) => /^[a-f0-9]{64}$/.test(token.tokenHash))));
          assert.ok(devices.filter((device) => device.registrationKeyHash).every((device) => /^[a-f0-9]{64}$/.test(device.registrationKeyHash)));
        });

        await t.test('public registration enforces its per-instance rate limit before writing a second device', async () => {
          await withEnvironment({ MOBILE_DEVICE_REGISTRATION_RATE_LIMIT: '1' }, async () => {
            const limited = await createAuthenticatedApplication({ controllers: [MobileDeviceController], providers, seed: async () => ({}) });
            try {
              const transport = request(limited.app.getHttpServer());
              await checked('post', '/register', 201, payload(), undefined, transport);
              const before = await prisma.mobileDevice.count();
              await checked('post', '/register', 429, payload(), undefined, transport);
              assert.equal(await prisma.mobileDevice.count(), before);
            } finally { await limited.close(); }
          });
        });

        await t.test('registration settings refuse new devices when disabled or at the active-device limit', async () => {
          for (const [settings, code] of [
            [{ MOBILE_DEVICE_AUTO_REGISTRATION_ENABLED: 'false' }, 'device_auto_registration_disabled'],
            [{ MOBILE_DEVICE_MAX_ACTIVE_DEVICES: '1' }, 'active_device_limit_reached'],
          ]) {
            await withEnvironment(settings, async () => {
              const configured = await createAuthenticatedApplication({ controllers: [MobileDeviceController], providers, seed: async () => ({}) });
              try {
                const before = await prisma.mobileDevice.count();
                const error = await checked('post', '/register', 503, payload(), undefined, request(configured.app.getHttpServer()));
                assert.equal(error.code, code);
                assert.equal(await prisma.mobileDevice.count(), before);
              } finally { await configured.close(); }
            });
          }
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
