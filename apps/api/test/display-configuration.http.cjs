const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { loadSource } = require('../../../scripts/documentation/runtime.cjs');
const { fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { createDisplayApplication } = require('./support/display-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { displayDeviceOpenApi } = require('../scripts/display-device-openapi.cjs');
const { displayAdminOpenApi } = require('../scripts/display-admin-openapi.cjs');

test('Display configuration remains scoped, revisioned and compatible with the real TV client', { timeout: 180000 }, async (t) => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment({ ...fixtureEnvironment(fixture), DISPLAY_AUTH_SECRET: 'synthetic-configuration-secret',
      DISPLAY_PAIRING_CODE_TTL_SECONDS: '600', DISPLAY_PAIRING_DELIVERY_TTL_SECONDS: '86400',
      DISPLAY_PAIRING_RATE_LIMIT: '1000', DISPLAY_PAIRING_RATE_WINDOW_SECONDS: '900' }, async () => {
      const system = await createDisplayApplication();
      const { prisma, users } = system;
      try {
        await system.app.listen(0, '127.0.0.1');
        const apiUrl = `${await system.app.getUrl()}/api`;
        const client = loadSource('apps/pdt-display/src/display/display-api.ts', {
          mocks: { '../config/env': { ENV: { API_URL: apiUrl } } },
        });
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await displayDeviceOpenApi());
        const validateAdmin = responseContract(await displayAdminOpenApi());
        const tokens = {};
        for (const role of ['editor', 'linker', 'denied']) {
          const response = await http.post('/api/auth/login').send({ email: users[role].email, password: system.password }).expect(201);
          tokens[role] = response.body.accessToken;
        }
        const admin = async (method, path, body, status = 200, token = tokens.editor) => {
          let operation = http[method](`/api/displays${path}`).auth(token, { type: 'bearer' });
          if (body !== undefined) operation = operation.send(body);
          const response = await operation.expect(status);
          const route = `/api/displays${path.replace(/^\/[0-9a-f-]{36}(?=\/|$)/, '/{id}')}`;
          validateAdmin(method, route, response);
          return response.body;
        };
        const linked = async (name) => {
          const display = await admin('post', '', { name }, 201);
          const session = (await http.post('/api/displays/pairing-requests').send({ deviceIdentifier: randomUUID() }).expect(201)).body;
          await admin('post', `/${display.id}/link`, { code: session.pairingCode }, 200, tokens.linker);
          const credential = (await http.get('/api/displays/pairing-status').query({ deviceIdentifier: session.deviceIdentifier })
            .set('X-Display-Pairing-Token', session.pairingToken).expect(200)).body;
          return { display, session, credential };
        };
        const getConfiguration = async (token, status = 200, query = {}) => {
          let operation = http.get('/api/displays/configuration').query(query);
          if (token) operation = operation.auth(token, { type: 'bearer' });
          const response = await operation.expect(status);
          validate('get', '/api/displays/configuration', response);
          return response.body;
        };
        const consume = async (credential) => {
          const body = await client.getDisplayConfiguration(credential);
          validate('get', '/api/displays/configuration', { status: 200, body });
          return body;
        };
        const read = (display) => prisma.display.findUniqueOrThrow({ where: { id: display.id } });
        const settings = (revision = 1, overrides = {}) => ({ name: 'Synthetic updated display',
          listTransitionSeconds: 25, promoTransitionSeconds: 20, theme: 'BUTCHERY', footerText: 'Synthetic footer',
          verticalLayout: true, showLogo: false, promotionalOnly: true, showNews: true,
          expectedConfigurationRevision: revision, ...overrides });
        const waitForBlockedUpdates = async (table, count) => {
          let waiters = 0;
          for (let attempt = 0; attempt < 80 && waiters < count; attempt++) {
            await fixture.client.query('SELECT pg_stat_clear_snapshot()');
            const { rows: [row] } = await fixture.client.query(`
              SELECT COUNT(*)::int AS count FROM pg_stat_activity
              WHERE datname = current_database() AND usename = 'pdt_runtime'
                AND query LIKE $1 AND query ILIKE '%UPDATE%'
                AND cardinality(pg_blocking_pids(pid)) > 0
            `, [`%"${table}"%`]);
            waiters = row.count;
            if (waiters < count) await delay(25);
          }
          assert.equal(waiters, count, `expected ${count} blocked updates on ${table}`);
        };

        await t.test('requires TV identity and never selects another display from query parameters', async () => {
          const a = await linked('Synthetic screen A');
          const b = await linked('Synthetic screen B');
          assert.equal((await getConfiguration(null, 401)).code, 'display_credential_missing');
          await getConfiguration(tokens.editor, 401);
          await getConfiguration('pdt_display_invalid', 401);
          await prisma.displayDevice.update({ where: { id: a.session.deviceId }, data: { lastSeenAt: new Date(0) } });
          const body = await getConfiguration(a.credential.deviceToken, 200, { displayId: b.display.id, deviceIdentifier: b.session.deviceIdentifier });
          assert.equal(body.displayId, a.display.id);
          assert.equal(body.name, a.display.name);
          assert.deepEqual(Object.keys(body).sort(), ['configuration', 'configurationRevision', 'contentRevision', 'displayId', 'name', 'serverTime', 'updatedAt']);
          assert.deepEqual(Object.keys(body.configuration).sort(), ['footerText', 'listTransitionSeconds', 'locationCityCode', 'locationCityName', 'locationState',
            'promoTransitionSeconds', 'promotionalOnly', 'showLogo', 'showNews', 'store', 'storeId', 'theme', 'timeZone', 'verticalLayout']);
          assert.ok(!JSON.stringify(body).includes(a.credential.deviceToken));
          assert.equal(body.configuration.store, null);
          assert.equal(body.configuration.timeZone, null);
          assert.equal(body.configuration.listTransitionSeconds, 15);
          assert.equal(body.configuration.promoTransitionSeconds, 10);
          assert.equal(body.configuration.showLogo, true);
          const device = await prisma.displayDevice.findUniqueOrThrow({ where: { id: a.session.deviceId } });
          assert.ok(device.lastSeenAt > new Date(0));
          assert.equal((await consume(b.credential)).displayId, b.display.id);
          await assert.rejects(client.getDisplayConfiguration({ ...a.credential, displayId: b.display.id }), { code: 'invalid_display_configuration' });
        });

        await t.test('the real TV client reads normalized settings, store and location after an administrative edit', async () => {
          const { display, credential } = await linked('Synthetic editable screen');
          const store = await prisma.store.create({ data: { id: 9101, cnpj: '00000000009101', storeName: '   ', description: ' Synthetic fallback store ', activeStatus: false } });
          const original = await read(display);
          const updated = await admin('patch', `/${display.id}`, settings(1, { name: ' Synthetic configured screen ', storeId: String(store.id),
            listTransitionSeconds: '25', locationState: ' sp ', locationCityCode: '3550308', locationCityName: ' São Paulo ',
            timeZone: 'UTC', contentRevision: 999, unexpected: 'discarded' }));
          assert.equal(updated.configurationRevision, original.configurationRevision + 1);
          assert.equal(updated.contentRevision, original.contentRevision + 1);
          const body = await consume(credential);
          assert.equal(body.name, 'Synthetic configured screen');
          assert.equal(body.configurationRevision, updated.configurationRevision);
          assert.deepEqual(body.configuration, { storeId: store.id, store: { id: store.id, name: 'Synthetic fallback store' },
            locationState: 'SP', locationCityCode: 3550308, locationCityName: 'São Paulo', timeZone: 'America/Sao_Paulo',
            listTransitionSeconds: 25, promoTransitionSeconds: 20, theme: 'BUTCHERY', footerText: 'Synthetic footer',
            verticalLayout: true, showLogo: false, promotionalOnly: true, showNews: true });
          const repeated = await consume(credential);
          assert.equal(repeated.configurationRevision, body.configurationRevision);
          assert.equal(repeated.contentRevision, body.contentRevision);
          assert.equal(repeated.updatedAt, body.updatedAt);
          assert.deepEqual(repeated.configuration, body.configuration);
        });

        await t.test('invalid location, store, DTO or permission leaves persisted configuration unchanged', async () => {
          const { display } = await linked('Synthetic validated screen');
          const before = await read(display);
          await admin('patch', `/${display.id}`, settings(), 403, tokens.denied);
          await admin('patch', `/${display.id}`, settings(), 403, tokens.linker);
          await admin('patch', `/${display.id}`, settings(1, { showLogo: 'true' }), 400);
          assert.equal((await admin('patch', `/${display.id}`, settings(1, { locationState: 'SP' }), 400)).code, 'display_location_incomplete');
          assert.equal((await admin('patch', `/${display.id}`, settings(1, { locationState: 'AM', locationCityCode: 3550308, locationCityName: 'Synthetic city' }), 400)).code, 'display_location_mismatch');
          assert.equal((await admin('patch', `/${display.id}`, settings(1, { storeId: 999999 }), 400)).code, 'display_store_not_found');
          assert.deepEqual(await read(display), before);
          assert.equal((await admin('patch', `/${randomUUID()}`, settings(), 404)).code, 'display_not_found');
        });

        await t.test('a stale edit conflicts and concurrent edits claim the revision only once', async () => {
          const { display, credential } = await linked('Synthetic revisioned screen');
          await admin('patch', `/${display.id}`, settings());
          const before = await read(display);
          assert.equal((await admin('patch', `/${display.id}`, settings(1, { name: 'Stale edit' }), 409)).code, 'display_configuration_changed');
          assert.deepEqual(await read(display), before);
          let transactionOpen = false;
          let pending;
          let responses;
          const edits = [settings(2, { name: 'Concurrent A', theme: 'BAKERY' }), settings(2, { name: 'Concurrent B', theme: 'PRODUCE' })];
          try {
            await fixture.client.query('BEGIN');
            transactionOpen = true;
            await fixture.client.query('SELECT id FROM "Display" WHERE id = $1 FOR UPDATE', [display.id]);
            pending = Promise.all(edits.map((body) => http.patch(`/api/displays/${display.id}`).auth(tokens.editor, { type: 'bearer' }).send(body).then((response) => response)));
            pending.catch(() => {});
            await waitForBlockedUpdates('Display', 2);
            await fixture.client.query('COMMIT');
            transactionOpen = false;
            responses = await pending;
          } finally {
            if (transactionOpen) await fixture.client.query('ROLLBACK');
            await Promise.allSettled([pending]);
          }
          assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
          for (const response of responses) validateAdmin('patch', '/api/displays/{id}', response);
          assert.equal(responses.find((response) => response.status === 409).body.code, 'display_configuration_changed');
          const winner = responses.findIndex((response) => response.status === 200);
          const body = await consume(credential);
          assert.equal(body.configurationRevision, before.configurationRevision + 1);
          assert.equal(body.contentRevision, before.contentRevision + 1);
          assert.equal(body.name, edits[winner].name);
          assert.equal(body.configuration.theme, edits[winner].theme);
        });

        await t.test('location cannot be cleared with playlists and omission clears optional fields after removing them', async () => {
          const { display, credential } = await linked('Synthetic scheduled screen');
          const store = await prisma.store.create({ data: { id: 9103, cnpj: '00000000009103', storeName: 'Synthetic removable store' } });
          await admin('patch', `/${display.id}`, settings(1, { storeId: store.id, locationState: 'AM', locationCityCode: 1301407, locationCityName: 'Eirunepé' }));
          assert.equal((await consume(credential)).configuration.timeZone, 'America/Eirunepe');
          const playlist = await prisma.displayMediaPlaylist.create({ data: { title: 'Synthetic scheduled playlist' } });
          const assignment = await prisma.displayMediaPlaylistAssignment.create({ data: {
            displayId: display.id, playlistId: playlist.id, position: 0, scheduleType: 'WEEKLY', weekdays: [1],
          } });
          const before = await read(display);
          assert.equal((await admin('patch', `/${display.id}`, settings(2), 400)).code, 'display_location_required_by_playlists');
          assert.deepEqual(await read(display), before);
          await prisma.displayMediaPlaylistAssignment.delete({ where: { id: assignment.id } });
          const replacement = settings(2);
          delete replacement.footerText;
          await admin('patch', `/${display.id}`, replacement);
          const body = await consume(credential);
          for (const field of ['storeId', 'store', 'locationState', 'locationCityCode', 'locationCityName', 'timeZone', 'footerText']) assert.equal(body.configuration[field], null);
        });

        await t.test('store metadata can change the payload without incrementing the display revision', async () => {
          const { display, credential } = await linked('Synthetic store metadata screen');
          const store = await prisma.store.create({ data: { id: 9102, cnpj: '00000000009102', storeName: 'Original synthetic store' } });
          await admin('patch', `/${display.id}`, settings(1, { storeId: store.id }));
          const before = await consume(credential);
          await prisma.store.update({ where: { id: store.id }, data: { storeName: 'Renamed synthetic store' } });
          const after = await consume(credential);
          assert.equal(after.configurationRevision, before.configurationRevision);
          assert.equal(after.updatedAt, before.updatedAt);
          assert.equal(after.configuration.store.name, 'Renamed synthetic store');
          assert.notDeepEqual(after.configuration, before.configuration);
        });

        await t.test('a credential revoked after the guard is rechecked before returning configuration', async () => {
          const { display, session, credential } = await linked('Synthetic revoked screen');
          let transactionOpen = false;
          let pending;
          try {
            await fixture.client.query('BEGIN');
            transactionOpen = true;
            // Model an uncommitted revocation. The guard sees the previous committed
            // credential; the domain's conditional update must recheck after commit.
            await fixture.client.query(`UPDATE "DisplayDevice" SET status = 'UNLINKED', "displayId" = NULL,
              "credentialHash" = NULL, "credentialVersion" = "credentialVersion" + 1,
              "pairingSecretHash" = NULL, "pairingSessionExpiresAt" = NULL WHERE id = $1`, [session.deviceId]);
            pending = http.get('/api/displays/configuration').auth(credential.deviceToken, { type: 'bearer' }).then((response) => response);
            pending.catch(() => {});
            await waitForBlockedUpdates('DisplayDevice', 1);
            await fixture.client.query('COMMIT');
            transactionOpen = false;
            const response = await pending;
            assert.equal(response.status, 401);
            validate('get', '/api/displays/configuration', response);
            assert.equal(response.body.code, 'display_credential_invalid');
            await assert.rejects(client.getDisplayConfiguration(credential), { status: 401, code: 'display_credential_invalid' });
            assert.equal((await read(display)).configurationRevision, 1);
          } finally {
            if (transactionOpen) await fixture.client.query('ROLLBACK');
            await Promise.allSettled([pending]);
          }
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
