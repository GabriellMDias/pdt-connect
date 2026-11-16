const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { loadSource } = require('../../../scripts/documentation/runtime.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { displayPairingOpenApi } = require('../scripts/display-pairing-openapi.cjs');
const { DisplayController } = require('../src/display/display.controller');
const { DisplayAdminController } = require('../src/display/display-admin.controller');
const { DisplayService } = require('../src/display/display.service');
const { DisplayPairingRateLimitGuard } = require('../src/display/display-pairing-rate-limit.guard');
const { DisplayWeatherService } = require('../src/display-weather/display-weather.service');
const { MobileUpdatesService } = require('../src/mobile-updates/mobile-updates.service');

const controllers = [DisplayController, DisplayAdminController];
const providers = [DisplayService, DisplayPairingRateLimitGuard,
  { provide: DisplayWeatherService, useValue: {} },
  { provide: MobileUpdatesService, useValue: {} }];

async function seed(prisma) {
  const seeded = await seedUsers(prisma, ['editor', 'linker', 'denied']);
  for (const [role, code] of [['editor', 'displays:editar'], ['linker', 'displays:vincular']]) {
    const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
    await prisma.userPermission.create({ data: { userId: seeded.users[role].id, permissionId: permission.id } });
  }
  return seeded;
}

test('Display pairing, credential delivery and unlink on real HTTP and PostgreSQL', { timeout: 180000 }, async (t) => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment({ ...fixtureEnvironment(fixture), DISPLAY_AUTH_SECRET: 'synthetic-display-secret-only',
      DISPLAY_PAIRING_CODE_TTL_SECONDS: '600', DISPLAY_PAIRING_DELIVERY_TTL_SECONDS: '86400',
      DISPLAY_PAIRING_RATE_LIMIT: '1000', DISPLAY_PAIRING_RATE_WINDOW_SECONDS: '900' }, async () => {
      const system = await createAuthenticatedApplication({ controllers, providers, seed });
      const { prisma, users } = system;
      try {
        await system.app.listen(0, '127.0.0.1');
        const apiUrl = `${await system.app.getUrl()}/api`;
        const client = loadSource('apps/pdt-display/src/display/display-api.ts', {
          mocks: { '../config/env': { ENV: { API_URL: apiUrl } } },
        });
        const http = request(system.app.getHttpServer());
        const specification = await displayPairingOpenApi();
        const validate = responseContract(specification);
        const operatorTokens = {};
        const secretValues = new Set();
        for (const role of ['editor', 'linker', 'denied']) {
          const response = await http.post('/api/auth/login').send({ email: users[role].email, password: system.password }).expect(201);
          operatorTokens[role] = response.body.accessToken;
        }
        const checked = async (method, path, status, body, { token, pairingToken, transport = http } = {}) => {
          let operation = transport[method]('/api/displays'+path);
          if (token) operation = operation.auth(token, { type: 'bearer' });
          if (pairingToken) operation = operation.set('X-Display-Pairing-Token', pairingToken);
          if (body !== undefined) operation = operation.send(body);
          const response = await operation.expect(status);
          const canonicalPath = '/api/displays'+path.split('?')[0];
          if (specification.paths[canonicalPath]?.[method]) validate(method, canonicalPath, response);
          return response.body;
        };
        const initiate = async (identifier = randomUUID()) => {
          const issued = await checked('post', '/pairing-requests', 201, { deviceIdentifier: identifier });
          secretValues.add(issued.pairingCode);
          secretValues.add(issued.pairingToken);
          return issued;
        };
        const poll = (session, status = 200, pairingToken = session.pairingToken) => checked('get',
          `/pairing-status?deviceIdentifier=${session.deviceIdentifier}`, status, undefined, { pairingToken });
        const logical = (name) => checked('post', '', 201, { name }, { token: operatorTokens.editor });
        const link = (display, session, status = 200, token = operatorTokens.linker) => checked('post',
          `/${display.id}/link`, status, { code: session.pairingCode }, { token });
        const state = (session) => prisma.displayDevice.findUniqueOrThrow({ where: { id: session.deviceId }, include: { telemetry: true } });

        await t.test('validates the installation and requires the pairing secret before revealing status', async () => {
          const before = await prisma.displayDevice.count();
          await checked('post', '/pairing-requests', 400, { deviceIdentifier: 'invalid' });
          assert.equal(await prisma.displayDevice.count(), before);
          const identifier = randomUUID();
          const session = await initiate(`  ${identifier.toUpperCase()}  `);
          assert.equal(session.deviceIdentifier, identifier);
          assert.equal(session.deviceId, session.displayId, 'pending APK compatibility alias identifies the physical TV');
          const waiting = await poll(session);
          assert.equal(waiting.status, 'PENDING');
          assert.equal(waiting.linked, false);
          assert.ok(!Object.hasOwn(waiting, 'deviceToken'));
          const missing = await poll(session, 401, null);
          assert.deepEqual(await poll(session, 401, 'wrong-session-secret'), missing);
          assert.deepEqual(await poll({ ...session, deviceIdentifier: randomUUID() }, 401), missing);
          assert.equal(missing.code, 'display_pairing_session_invalid');
        });

        await t.test('renewal replaces pending secrets and distinguishes expired code from delivery expiry', async () => {
          const original = await initiate();
          const renewed = await initiate(original.deviceIdentifier);
          assert.equal(renewed.deviceId, original.deviceId);
          assert.ok(renewed.pairingToken !== original.pairingToken);
          await poll(original, 401);
          await prisma.displayDevice.update({ where: { id: renewed.deviceId }, data: { pairingCodeExpiresAt: new Date(0) } });
          assert.equal((await poll(renewed)).status, 'EXPIRED');
          const expired = await checked('post', '/pairing/lookup', 410, { code: renewed.pairingCode }, { token: operatorTokens.linker });
          assert.equal(expired.code, 'display_pairing_code_expired');
        });

        await t.test('separates operator permissions from the TV credential and consumes the code once', async () => {
          const session = await initiate();
          const display = await logical('Synthetic permission display');
          await checked('post', '/pairing/lookup', 401, { code: session.pairingCode });
          await checked('post', '/pairing/lookup', 403, { code: session.pairingCode }, { token: operatorTokens.denied });
          const found = await checked('post', '/pairing/lookup', 200,
            { code: session.pairingCode.toLowerCase().replace('-', ' ') }, { token: operatorTokens.linker });
          assert.equal(found.deviceId, session.deviceId);
          await link(display, session, 403, operatorTokens.editor);
          assert.equal((await state(session)).status, 'PENDING');
          const linked = await link(display, session);
          assert.equal(linked.device.id, session.deviceId);
          assert.equal(linked.id, display.id);
          assert.equal(linked.status, 'LINKED');
          assert.ok(!JSON.stringify(linked).includes(session.pairingToken));
          assert.equal((await checked('post', '/pairing/lookup', 404, { code: session.pairingCode }, { token: operatorTokens.linker })).code, 'display_pairing_code_not_found');
          assert.equal((await checked('post', '/pairing-requests', 409, { deviceIdentifier: session.deviceIdentifier })).code, 'display_already_linked');
          const credential = await poll(session);
          secretValues.add(credential.deviceToken);
          await checked('post', '/heartbeat', 401, {}, { token: operatorTokens.editor });
          await checked('post', `/${display.id}/unlink`, 401, { expectedCredentialVersion: 1 }, { token: credential.deviceToken });
        });

        await t.test('the actual TV client receives its logical Display and sends a heartbeat over loopback', async () => {
          const identifier = randomUUID();
          const session = await client.requestPairing(identifier);
          secretValues.add(session.pairingCode);
          secretValues.add(session.pairingToken);
          const pending = await client.getPairingStatus(session);
          validate('get', '/api/displays/pairing-status', { status: 200, body: pending });
          assert.equal(pending.linked, false);
          const display = await logical('Synthetic client display');
          await link(display, session);
          const credential = await client.getPairingStatus(session);
          validate('get', '/api/displays/pairing-status', { status: 200, body: credential });
          secretValues.add(credential.deviceToken);
          assert.equal(credential.displayId, display.id);
          assert.equal(credential.deviceId, session.deviceId);
          assert.notEqual(credential.displayId, credential.deviceId);
          const repeated = await poll(session);
          assert.ok(repeated.deviceToken === credential.deviceToken, 'delivery retries return the same versioned credential');
          await client.sendHeartbeat(credential, { application: { version: '2.8.0', build: '7' } });
          const telemetry = (await state(session)).telemetry;
          assert.equal(telemetry.appVersion, '2.8.0');
          assert.equal(telemetry.appBuild, '7');
          assert.ok(telemetry.lastHeartbeatAt);
          await checked('post', '/heartbeat', 200, {}, { token: credential.deviceToken });
          await checked('post', '/heartbeat', 400, { storage: { totalBytes: -1 } }, { token: credential.deviceToken });
          await checked('post', '/heartbeat', 400, { player: {} }, { token: credential.deviceToken });
          await checked('post', '/heartbeat', 200, { application: { version: null }, screen: { orientation: null },
            storage: { totalBytes: null }, lastError: null, player: null, weather: null, updater: null }, { token: credential.deviceToken });
          assert.equal((await state(session)).telemetry.appVersion, '2.8.0', 'null version preserves the last reported application version');
        });

        await t.test('unlink checks the credential version and preserves the logical display and playlist assignment', async () => {
          const session = await initiate();
          const display = await logical('Synthetic persistent display');
          const playlist = await prisma.displayMediaPlaylist.create({ data: { title: 'Synthetic playlist' } });
          const assignment = await prisma.displayMediaPlaylistAssignment.create({ data: {
            displayId: display.id, playlistId: playlist.id, position: 0, scheduleType: 'WEEKLY',
            weekdays: [1, 2, 3, 4, 5, 6, 7], dailyStartTime: '00:00', dailyEndTime: '23:59',
          } });
          await link(display, session);
          const credential = await poll(session);
          secretValues.add(credential.deviceToken);
          const before = await state(session);
          const conflict = await checked('post', `/${display.id}/unlink`, 409,
            { expectedCredentialVersion: before.credentialVersion + 1 }, { token: operatorTokens.editor });
          assert.equal(conflict.code, 'display_credential_changed');
          assert.deepEqual(await state(session), before);
          const unlinked = await checked('post', `/${display.id}/unlink`, 200,
            { expectedCredentialVersion: before.credentialVersion }, { token: operatorTokens.editor });
          assert.equal(unlinked.id, display.id);
          assert.equal(unlinked.name, display.name);
          assert.equal(unlinked.status, 'UNLINKED');
          assert.equal(unlinked.device, null);
          assert.equal(unlinked.credentialVersion, null);
          assert.deepEqual(await prisma.displayMediaPlaylistAssignment.findUnique({ where: { id: assignment.id } }), assignment);
          const after = await state(session);
          assert.equal(after.credentialVersion, before.credentialVersion + 1);
          assert.equal(after.unlinkedByUserId, users.editor.id);
          assert.equal(after.credentialHash, null);
          await poll(session, 401);
          await assert.rejects(client.sendHeartbeat(credential, {}), { status: 401, code: 'display_credential_invalid' });
          const next = await initiate(session.deviceIdentifier);
          assert.equal(next.deviceId, session.deviceId);
        });

        await t.test('ending credential delivery leaves the already issued device credential valid', async () => {
          const session = await initiate();
          const display = await logical('Synthetic delivery expiry');
          await link(display, session);
          const credential = await poll(session);
          secretValues.add(credential.deviceToken);
          await prisma.displayDevice.update({ where: { id: session.deviceId }, data: { pairingSessionExpiresAt: new Date(0) } });
          assert.equal((await poll(session, 401)).code, 'display_pairing_session_expired');
          await checked('post', '/heartbeat', 200, {}, { token: credential.deviceToken });
        });

        await t.test('two logical displays cannot claim the same TV concurrently', async () => {
          const session = await initiate();
          const displays = await Promise.all([logical('Concurrent display A'), logical('Concurrent display B')]);
          let transactionOpen = false;
          let pending;
          let responses;
          try {
            await fixture.client.query('BEGIN');
            transactionOpen = true;
            await fixture.client.query('SELECT id FROM "DisplayDevice" WHERE id = $1 FOR UPDATE', [session.deviceId]);
            pending = Promise.all(displays.map((display) => http.post(`/api/displays/${display.id}/link`)
              .auth(operatorTokens.linker, { type: 'bearer' }).send({ code: session.pairingCode }).then((response) => response)));
            pending.catch(() => {});
            let waiters = 0;
            for (let attempt = 0; attempt < 80 && waiters < 2; attempt++) {
              await fixture.client.query('SELECT pg_stat_clear_snapshot()');
              const { rows: [row] } = await fixture.client.query(`
                SELECT COUNT(*)::int AS count FROM pg_stat_activity
                WHERE datname = current_database() AND usename = 'pdt_runtime'
                  AND query LIKE '%DisplayDevice%' AND query ILIKE '%UPDATE%'
                  AND cardinality(pg_blocking_pids(pid)) > 0
              `);
              waiters = row.count;
              if (waiters < 2) await delay(25);
            }
            assert.equal(waiters, 2, 'both link requests must reach the contested device row');
            await fixture.client.query('COMMIT');
            transactionOpen = false;
            responses = await pending;
          } finally {
            if (transactionOpen) await fixture.client.query('ROLLBACK');
            await Promise.allSettled([pending]);
          }
          assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
          assert.equal(responses.find((response) => response.status === 409).body.code, 'display_pairing_already_claimed');
          const linked = await state(session);
          assert.equal(linked.displayId, responses.find((response) => response.status === 200).body.id);
          assert.equal(await prisma.displayDevice.count({ where: { displayId: { in: displays.map((display) => display.id) } } }), 1);
        });

        await t.test('the public rate limit rejects a second installation before writing it', async () => {
          await withEnvironment({ DISPLAY_PAIRING_RATE_LIMIT: '1' }, async () => {
            const limited = await createAuthenticatedApplication({ controllers, providers, seed: async () => ({}) });
            try {
              const transport = request(limited.app.getHttpServer());
              await checked('post', '/pairing-requests', 201, { deviceIdentifier: randomUUID() }, { transport });
              const before = await prisma.displayDevice.count();
              const rejected = await checked('post', '/pairing-requests', 429, { deviceIdentifier: randomUUID() }, { transport });
              assert.equal(rejected.code, 'display_pairing_rate_limited');
              assert.equal(await prisma.displayDevice.count(), before);
            } finally { await limited.close(); }
          });
          const devices = await prisma.displayDevice.findMany();
          const serialized = JSON.stringify(devices);
          for (const secret of secretValues) assert.ok(!serialized.includes(secret), 'plaintext pairing material escaped into persisted device state');
          for (const device of devices) {
            for (const field of ['pairingCodeHash', 'pairingSecretHash', 'credentialHash']) {
              if (device[field] !== null) assert.match(device[field], /^[a-f0-9]{64}$/);
            }
          }
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
