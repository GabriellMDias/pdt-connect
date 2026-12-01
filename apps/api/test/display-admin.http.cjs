const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { loadSource } = require('../../../scripts/documentation/runtime.cjs');
const { displayAdminOpenApi } = require('../scripts/display-admin-openapi.cjs');
const { fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { createDisplayApplication } = require('./support/display-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');

const root = '/api/displays';
const detailRoute = `${root}/{id}`;

async function seedOperators(prisma) {
  const result = await seedUsers(prisma, ['reader', 'editor', 'linker']);
  const grants = { reader: 'displays:consultar', editor: 'displays:editar', linker: 'displays:vincular' };
  for (const [role, code] of Object.entries(grants)) {
    const { id } = await prisma.permission.findUniqueOrThrow({ where: { code } });
    await prisma.userPermission.create({ data: { userId: result.users[role].id, permissionId: id } });
  }
  return result;
}

test('Display administration with the real Web and TV clients over HTTP and PostgreSQL', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment({ ...fixtureEnvironment(fixture), DISPLAY_AUTH_SECRET: 'synthetic-display-admin-fixture',
      DISPLAY_PAIRING_CODE_TTL_SECONDS: '600', DISPLAY_PAIRING_DELIVERY_TTL_SECONDS: '86400',
      DISPLAY_PAIRING_RATE_LIMIT: '1000', DISPLAY_PAIRING_RATE_WINDOW_SECONDS: '900' }, async () => {
      const system = await createDisplayApplication({ seed: seedOperators });
      const { prisma } = system;
      try {
        await system.app.listen(0, '127.0.0.1');
        const origin = await system.app.getUrl();
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await displayAdminOpenApi());
        const webTransport = loadSource('apps/web/src/services/api.ts');
        const { displaysApi } = loadSource('apps/web/src/pages/configuracoes/displays/api.ts', {
          mocks: { '../../../services/api': { ...webTransport, API_BASE: origin } },
        });
        const tvApi = loadSource('apps/pdt-display/src/display/display-api.ts', {
          mocks: { '../config/env': { ENV: { API_URL: `${origin}/api` } } },
        });
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          const response = await http.post('/api/auth/login').send({ email: user.email, password: system.password }).expect(201);
          tokens[role] = response.body.accessToken;
        }
        const read = async (route, status, { token = tokens.reader, id, query = {} } = {}) => {
          const call = http.get(route.replace('{id}', String(id))).query(query);
          if (token) call.auth(token, { type: 'bearer' });
          const response = await call.expect(status);
          validate('get', route, response);
          return response.body;
        };
        const list = async () => {
          const body = await displaysApi.list(tokens.reader);
          validate('get', root, { status: 200, body });
          return body;
        };
        const get = async id => {
          const body = await displaysApi.get(tokens.reader, id);
          validate('get', detailRoute, { status: 200, body });
          return body;
        };
        const write = async (method, route, status, { token = tokens.editor, id, body } = {}) => {
          const call = http[method](route.replace('{id}', String(id)));
          if (token) call.auth(token, { type: 'bearer' });
          if (body !== undefined) call.send(body);
          const response = await call.expect(status);
          validate(method, route, response);
          return response.body;
        };
        const create = async name => {
          const body = await displaysApi.create(tokens.editor, name);
          validate('post', root, { status: 201, body });
          return body;
        };
        const link = async id => {
          const session = await tvApi.requestPairing(randomUUID());
          await write('post', `${detailRoute}/link`, 200, { id, token: tokens.linker, body: { code: session.pairingCode } });
          const credential = await tvApi.getPairingStatus(session);
          assert.equal(credential.displayId, id);
          return { session, credential };
        };

        await t.test('both routes require the read permission and distinguish invalid from missing logical IDs', async () => {
          const { id } = await create('Display para autorização');
          const { credential } = await link(id);
          for (const route of [root, detailRoute]) {
            await read(route, 401, { id, token: null });
            await read(route, 401, { id, token: credential.deviceToken });
            await read(route, 403, { id, token: tokens.editor });
            await read(route, 403, { id, token: tokens.linker });
          }
          await read(detailRoute, 400, { id: 'sem-uuid' });
          assert.equal((await read(detailRoute, 404, { id: randomUUID() })).code, 'display_not_found');
          assert.equal((await read(detailRoute, 404, { id: credential.deviceId })).code, 'display_not_found');
        });

        await t.test('list and detail preserve unlinked defaults, global scope and the store label fallback', async () => {
          const older = await create('Tela anterior');
          const newer = await create('Tela mais recente');
          for (const [id, date] of [[older.id, '2024-01-01'], [newer.id, '2024-02-01']]) {
            await prisma.display.update({ where: { id }, data: { createdAt: new Date(date) } });
          }
          const store = await prisma.store.create({ data: {
            id: 9301, cnpj: '00000000009301', storeName: '   ', description: ' Loja sintética ', activeStatus: true,
          } });
          await displaysApi.update(tokens.editor, newer.id, { ...newer.configuration, name: newer.name,
            storeId: store.id, expectedConfigurationRevision: newer.configurationRevision });
          const rows = await list();
          const relevant = rows.filter(row => [older.id, newer.id].includes(row.id));
          assert.deepEqual(relevant.map(row => row.id), [newer.id, older.id]);
          assert.deepEqual(relevant.map(row => row.store), [{ id: store.id, name: 'Loja sintética' }, null]);
          assert.deepEqual((await read(root, 200, { query: { storeId: store.id } })).map(row => row.id), rows.map(row => row.id));
          const detail = await get(newer.id);
          assert.equal(detail.status, 'UNLINKED');
          assert.equal(detail.device, null);
          assert.equal(detail.credentialVersion, null);
          assert.equal(detail.lastSeenAt, null);
          assert.deepEqual(detail.configuration.store, detail.store);
          assert.equal(detail.diagnostics.connectionStatus, 'NOT_LINKED');
          assert.equal(detail.diagnostics.storage.totalBytes, null);
          assert.equal(detail.diagnostics.storage.health, 'UNKNOWN');
          assert.deepEqual(detail.diagnostics.content.activePlaylistIds, []);
          assert.equal(detail.diagnostics.weather.state, 'UNAVAILABLE');
          assert.equal(detail.diagnostics.application.updater.state, 'IDLE');
        });

        await t.test('a real heartbeat populates diagnostics with separate revisions, byte strings and no pairing secrets', async () => {
          const display = await create('Tela com telemetria completa');
          const { session, credential } = await link(display.id);
          const now = new Date().toISOString();
          const item = { playlistId: randomUUID(), mediaId: randomUUID(), playlistTitle: 'Playlist sintética',
            mediaName: 'Imagem sintética', mediaType: 'IMAGE', occurredAt: now };
          const error = { code: 'synthetic_error', message: 'Falha sintética', occurredAt: now };
          await tvApi.sendHeartbeat(credential, {
            device: { model: 'TV sintética', manufacturer: 'Fabricante sintético', androidVersion: '14' },
            application: { version: '2.8.0', build: '7' },
            screen: { widthPixels: 1920, heightPixels: 1080, resolution: '1920x1080', orientation: 'LANDSCAPE' },
            storage: { totalBytes: 1000, availableBytes: 50, usedBytes: 1, imagesBytes: 30 },
            memory: { totalBytes: 9007199254740991, availableBytes: 1000, lowMemory: false },
            content: { configuredRevision: 7, activeRevision: display.contentRevision, associatedPlaylistCount: 1,
              localPlaylistCount: 1, activePlaylistIds: [item.playlistId], lastSuccessfulSyncAt: now,
              observedAt: now, serverClockOffsetMs: -300000, pendingDownloadCount: 2, pendingDownloadBytes: 456,
              localImageCount: 1, localVideoCount: 0, localMediaBytes: 30, lastDownloadError: error,
              products: { configuredRevision: 'a'.repeat(64), activeRevision: 'a'.repeat(64), storedListingCount: 1,
                productCount: 2, imageCount: 1, imageBytes: 30, pendingImageDownloads: 0, pendingImageBytes: 0,
                lastSuccessfulSyncAt: now, lastError: error } },
            player: { state: 'PLAYING', current: item, lastSuccessfulItem: item,
              products: { listingId: randomUUID(), listingDescription: 'Painel sintético', page: 1,
                totalPages: 1, productIds: [1, 2], occurredAt: now }, lastError: error },
            weather: { state: 'CACHED', lastSuccessfulAt: now, ageSeconds: 30, location: 'Cidade sintética' },
            updater: { available: true, availableVersion: '2.8.1', availableBuild: 8, state: 'AVAILABLE' },
            lastError: error,
          });
          const telemetry = await prisma.displayTelemetry.findUniqueOrThrow({ where: { deviceId: credential.deviceId } });
          const persistedDevice = await prisma.displayDevice.findUniqueOrThrow({ where: { id: credential.deviceId } });
          const detail = await get(display.id);
          const summary = (await list()).find(row => row.id === display.id);
          assert.equal(detail.status, 'LINKED');
          assert.equal(detail.device.id, credential.deviceId);
          assert.equal(detail.device.identifier, session.deviceIdentifier);
          assert.equal(detail.device.identifierMasked, `${session.deviceIdentifier.slice(0, 8)}...${session.deviceIdentifier.slice(-6)}`);
          assert.equal(detail.credentialVersion, detail.device.credentialVersion);
          assert.equal(detail.diagnostics.connectionStatus, 'ONLINE');
          assert.equal(summary.diagnostics.appBuild, '7');
          assert.equal(summary.diagnostics.lastHeartbeatAt, telemetry.lastHeartbeatAt.toISOString());
          assert.equal(summary.diagnostics.storageFreePercentage, 5);
          assert.equal(summary.diagnostics.storageHealth, 'CRITICAL');
          assert.equal(detail.diagnostics.storage.usedBytes, '950');
          assert.equal(detail.diagnostics.memory.totalBytes, '9007199254740991');
          assert.equal(detail.diagnostics.content.configuredRevision, display.contentRevision);
          assert.equal(detail.diagnostics.content.reportedConfiguredRevision, 7);
          assert.equal(detail.diagnostics.content.status, 'SYNCHRONIZED');
          assert.equal(detail.diagnostics.products.status, 'ERROR');
          assert.deepEqual(detail.diagnostics.products.lastError, error);
          assert.equal(detail.diagnostics.downloads.pendingBytes, '456');
          assert.equal(detail.diagnostics.localMedia.totalBytes, '30');
          assert.equal(detail.diagnostics.clock.significantDifference, true);
          assert.equal(detail.diagnostics.player.current.startedAt, now);
          assert.equal(detail.diagnostics.player.lastSuccessfulItem.finishedAt, now);
          assert.deepEqual(detail.diagnostics.player.products.productIds, [1, 2]);
          assert.equal(detail.diagnostics.player.products.highlightedProductId, null);
          assert.equal(detail.diagnostics.weather.state, 'CACHED');
          assert.equal(detail.diagnostics.application.updater.state, 'AVAILABLE');
          assert.deepEqual(detail.diagnostics.lastError, error);
          const json = JSON.stringify([detail, summary]);
          for (const secret of [session.pairingCode, session.pairingToken, credential.deviceToken, persistedDevice.credentialHash].filter(Boolean)) {
            assert.ok(!json.includes(secret), 'administrative responses must omit authentication material');
          }
          assert.deepEqual(await prisma.displayDevice.findUnique({ where: { id: credential.deviceId } }), persistedDevice);
          assert.deepEqual(await prisma.displayTelemetry.findUnique({ where: { deviceId: credential.deviceId } }), telemetry);
        });

        await t.test('heartbeat freshness, storage thresholds and unlink are reflected without discarding configuration', async subtest => {
          const display = await create('Tela com conexões variáveis');
          const { credential } = await link(display.id);
          const initial = await get(display.id);
          assert.equal(initial.diagnostics.connectionStatus, 'OFFLINE');
          assert.equal(initial.diagnostics.lastHeartbeatAt, null);
          await tvApi.sendHeartbeat(credential, { storage: { totalBytes: 1000, availableBytes: 150 } });
          assert.equal((await get(display.id)).diagnostics.storage.health, 'ATTENTION');
          await tvApi.sendHeartbeat(credential, { storage: { totalBytes: 1000, availableBytes: 151 } });
          const online = await get(display.id);
          assert.equal(online.diagnostics.storage.health, 'HEALTHY');
          const boundary = Date.parse(online.diagnostics.lastHeartbeatAt) + 150000;
          let now = boundary;
          const clock = subtest.mock.method(Date, 'now', () => now);
          try {
            assert.equal((await get(display.id)).diagnostics.connectionStatus, 'ONLINE');
            now++;
            const offline = await get(display.id);
            assert.equal(offline.diagnostics.connectionStatus, 'OFFLINE');
            assert.equal(offline.status, 'LINKED');
            assert.equal(offline.diagnostics.storage.health, 'HEALTHY');
          } finally {
            clock.mock.restore();
          }
          const result = await displaysApi.unlink(tokens.editor, display.id, online.credentialVersion);
          validate('post', `${detailRoute}/unlink`, { status: 200, body: result });
          const unlinked = await get(display.id);
          assert.equal(unlinked.diagnostics.connectionStatus, 'NOT_LINKED');
          assert.equal(unlinked.diagnostics.lastHeartbeatAt, null);
          assert.equal(unlinked.diagnostics.storage.health, 'UNKNOWN');
          assert.equal(unlinked.device, null);
          assert.deepEqual(unlinked.configuration, initial.configuration);
        });

        await t.test('administrative writes check permissions before validation and reject invalid input without mutation', async () => {
          const display = await create('Tela para validar escritas');
          const beforeDisplays = await list();
          const routes = [
            ['post', root],
            ['patch', detailRoute],
            ['post', `${detailRoute}/unlink`],
            ['post', `${detailRoute}/link`],
            ['post', `${root}/pairing/lookup`],
            ['delete', detailRoute],
          ];
          for (const [method, route] of routes) {
            await write(method, route, 401, { id: display.id, token: null });
            await write(method, route, 403, { id: display.id, token: tokens.reader });
          }
          await write('post', root, 400, { body: { name: '   ' } });
          await write('patch', detailRoute, 400, { id: display.id, body: {} });
          await write('post', `${detailRoute}/unlink`, 400, { id: display.id, body: { expectedCredentialVersion: 1.5 } });
          await write('post', `${detailRoute}/link`, 400, { id: display.id, token: tokens.linker, body: { code: 'invalid' } });
          await write('post', `${root}/pairing/lookup`, 400, { token: tokens.linker, body: { code: 'invalid' } });
          await write('delete', detailRoute, 400, { id: 'sem-uuid' });
          assert.deepEqual(await list(), beforeDisplays);
        });

        await t.test('deletion rolls back on a database failure and then removes only the display and its dependent records', async () => {
          const display = await create('Tela para excluir');
          const { session, credential } = await link(display.id);
          await tvApi.sendHeartbeat(credential, { application: { version: '2.8.0', build: '7' } });
          const store = await prisma.store.create({ data: { id: 9302, cnpj: '00000000009302', storeName: 'Loja sintética' } });
          const playlist = await prisma.displayMediaPlaylist.create({ data: { title: 'Playlist compartilhada' } });
          const media = await prisma.displayMedia.create({ data: { originalName: 'Imagem sintética', type: 'IMAGE',
            mimeType: 'image/png', sizeBytes: 1, sha256: 'a'.repeat(64), storageKey: 'synthetic/admin-delete.png' } });
          const playlistItem = await prisma.displayMediaPlaylistItem.create({ data: { playlistId: playlist.id, mediaId: media.id, position: 0 } });
          const listing = await prisma.displayProductListing.create({ data: { storeId: store.id, description: 'Lista compartilhada' } });
          const playlistAssignment = await prisma.displayMediaPlaylistAssignment.create({ data: {
            displayId: display.id, playlistId: playlist.id, position: 0, scheduleType: 'WEEKLY',
            weekdays: [1], dailyStartTime: '00:00', dailyEndTime: '23:59',
          } });
          const productAssignment = await prisma.displayProductListingAssignment.create({ data: {
            displayId: display.id, listingId: listing.id, position: 0,
          } });
          const ownedRecords = () => Promise.all([
            prisma.display.findUnique({ where: { id: display.id } }),
            prisma.displayDevice.findUnique({ where: { id: credential.deviceId } }),
            prisma.displayTelemetry.findUnique({ where: { deviceId: credential.deviceId } }),
            prisma.displayMediaPlaylistAssignment.findUnique({ where: { id: playlistAssignment.id } }),
            prisma.displayProductListingAssignment.findUnique({ where: { id: productAssignment.id } }),
          ]);
          const before = await ownedRecords();
          assert.ok(before.every(Boolean));
          await fixture.client.query(`
            CREATE FUNCTION pdt_test_block_display_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
              RAISE EXCEPTION 'synthetic display deletion failure';
            END;
            $$;
            CREATE TRIGGER pdt_test_block_display_deletion BEFORE DELETE ON "Display"
            FOR EACH ROW EXECUTE FUNCTION pdt_test_block_display_deletion();
          `);
          try {
            await write('delete', detailRoute, 500, { id: display.id });
            assert.deepEqual(await ownedRecords(), before);
          } finally {
            await fixture.client.query(`
              DROP TRIGGER pdt_test_block_display_deletion ON "Display";
              DROP FUNCTION pdt_test_block_display_deletion();
            `);
          }
          await tvApi.sendHeartbeat(credential, {});
          const body = await displaysApi.deleteDisplay(tokens.editor, display.id);
          validate('delete', detailRoute, { status: 200, body });
          assert.deepEqual(body, { id: display.id, name: display.name, deleted: true,
            removed: { removedDevices: 1, playlistAssignments: 1, productListingAssignments: 1 } });
          assert.deepEqual(await ownedRecords(), [null, null, null, null, null]);
          assert.deepEqual(await Promise.all([
            prisma.store.findUnique({ where: { id: store.id } }),
            prisma.displayMediaPlaylist.findUnique({ where: { id: playlist.id } }),
            prisma.displayMedia.findUnique({ where: { id: media.id } }),
            prisma.displayMediaPlaylistItem.findUnique({ where: { id: playlistItem.id } }),
            prisma.displayProductListing.findUnique({ where: { id: listing.id } }),
          ]), [store, playlist, media, playlistItem, listing]);
          assert.equal((await read(detailRoute, 404, { id: display.id })).code, 'display_not_found');
          assert.equal((await write('delete', detailRoute, 404, { id: display.id })).code, 'display_not_found');
          await assert.rejects(tvApi.sendHeartbeat(credential, {}), { status: 401, code: 'display_credential_invalid' });
          const replacement = await tvApi.requestPairing(session.deviceIdentifier);
          assert.notEqual(replacement.deviceId, credential.deviceId);
          assert.equal((await tvApi.getPairingStatus(replacement)).status, 'PENDING');
          assert.equal(await prisma.displayTelemetry.findUnique({ where: { deviceId: replacement.deviceId } }), null);
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
