const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { loadSource } = require('../../../scripts/documentation/runtime.cjs');
const { fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { createDisplayApplication } = require('./support/display-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { displayDeviceOpenApi } = require('../scripts/display-device-openapi.cjs');
const { createContentFixture } = require('../../pdt-display/test/support/content-fixture.cjs');
const { HttpService } = require('@nestjs/axios');
const axios = require('axios');
const { PgService } = require('../src/db/pg/pg.service');
const { DisplayContentController } = require('../src/display/display-content.controller');
const { DisplayContentService } = require('../src/display/display-content.service');
const { DisplayMediaStorage, FilesystemDisplayMediaStorage } = require('../src/display-media/display-media.storage');
const { DisplayProductSnapshotService } = require('../src/display-product-listing/display-product-snapshot.service');
const { DisplayProductImageService } = require('../src/display-product-listing/display-product-image.service');
const { DisplayProductImageStorage, FilesystemDisplayProductImageStorage } = require('../src/display-product-listing/display-product-image.storage');

const manifestRoute = '/api/displays/content/manifest';
const mediaRoute = '/api/displays/content/media/{mediaId}';
const imageRoute = '/api/displays/content/product-images/{listingId}/{productId}/{imageHash}';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK1kAAAAASUVORK5CYII=', 'base64');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const rawBuffer = (response, callback) => {
  const chunks = [];
  response.on('data', (chunk) => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
  response.on('error', callback);
};

test('Display content authorizes files and synchronizes the actual TV cache with isolated ERP data', { timeout: 180000 }, async (t) => {
  const temporaryParent = fs.realpathSync(tmpdir());
  const root = fs.mkdtempSync(path.join(temporaryParent, 'pdt-content-http-'));
  let fixture;
  try {
    fixture = await createPostgresFixture();
    await fixture.migrate();
    const erp = await fixture.createDatabase('display_erp');
    await erp.client.query(fs.readFileSync(path.join(__dirname, 'support/display-product-catalog.sql'), 'utf8'));
    await erp.client.query(`REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      GRANT USAGE ON SCHEMA public, connect TO pdt_catalog;
      GRANT SELECT ON ALL TABLES IN SCHEMA public, connect TO pdt_catalog;`);
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database,
      PDT_STORAGE_PATH: root, DISPLAY_AUTH_SECRET: 'synthetic-content-secret',
      DISPLAY_PAIRING_CODE_TTL_SECONDS: '600', DISPLAY_PAIRING_DELIVERY_TTL_SECONDS: '86400',
      DISPLAY_PAIRING_RATE_LIMIT: '1000', DISPLAY_PAIRING_RATE_WINDOW_SECONDS: '900',
      PRODUCT_IMAGE_CACHE_TTL_SECONDS: '86400', PRODUCT_IMAGE_CLIENT_CACHE_SECONDS: '3600',
      PRODUCT_IMAGE_MAX_BYTES: '10485760', PRODUCT_IMAGE_HTTP_TIMEOUT_MS: '8000',
      DISPLAY_MEDIA_IMAGE_MAX_BYTES: '26214400', DISPLAY_MEDIA_VIDEO_MAX_BYTES: '536870912',
      DISPLAY_PRODUCT_SNAPSHOT_CACHE_TTL_SECONDS: '90', DISPLAY_PRODUCT_SNAPSHOT_IMAGE_CONCURRENCY: '6' }, async () => {
      let externalHttpAttempts = 0;
      const system = await createDisplayApplication({
        controllers: [DisplayContentController],
        providers: [DisplayContentService, DisplayProductSnapshotService, DisplayProductImageService,
          { provide: DisplayMediaStorage, useClass: FilesystemDisplayMediaStorage },
          { provide: DisplayProductImageStorage, useClass: FilesystemDisplayProductImageStorage },
          { provide: HttpService, useValue: new HttpService(axios.create({ adapter: async () => {
            externalHttpAttempts++;
            throw new Error('External HTTP is outside this isolated fixture');
          } })) }],
      });
      const { prisma, users } = system;
      try {
        await system.app.listen(0, '127.0.0.1');
        const apiUrl = `${await system.app.getUrl()}/api`;
        const client = loadSource('apps/pdt-display/src/display/display-api.ts', { mocks: { '../config/env': { ENV: { API_URL: apiUrl } } } });
        const http = request(system.app.getHttpServer());
        const specification = await displayDeviceOpenApi();
        const validate = responseContract(specification);
        const assertNoStoragePath = (value) => {
          if (typeof value === 'string') assert.ok(!value.replaceAll('\\', '/').toLowerCase().includes(root.replaceAll('\\', '/').toLowerCase()), 'storage path must not leave the API');
          else if (value && typeof value === 'object') Object.values(value).forEach(assertNoStoragePath);
        };
        const mediaStorage = system.app.get(DisplayMediaStorage);
        const imageStorage = system.app.get(DisplayProductImageStorage);
        const snapshots = system.app.get(DisplayProductSnapshotService);
        const tokens = {};
        for (const role of ['editor', 'linker']) tokens[role] = (await http.post('/api/auth/login')
          .send({ email: users[role].email, password: system.password }).expect(201)).body.accessToken;
        const admin = async (method, route, body, status = 200, token = tokens.editor) =>
          (await http[method](`/api/displays${route}`).auth(token, { type: 'bearer' }).send(body).expect(status)).body;
        let sequence = 7300;
        const scenario = async (name, { location = true, content = true } = {}) => {
          const display = await admin('post', '', { name }, 201);
          const session = (await http.post('/api/displays/pairing-requests').send({ deviceIdentifier: randomUUID() }).expect(201)).body;
          await admin('post', `/${display.id}/link`, { code: session.pairingCode }, 200, tokens.linker);
          const credential = (await http.get('/api/displays/pairing-status').query({ deviceIdentifier: session.deviceIdentifier })
            .set('X-Display-Pairing-Token', session.pairingToken).expect(200)).body;
          if (location) await admin('patch', `/${display.id}`, { name, expectedConfigurationRevision: 1,
            locationState: 'SP', locationCityCode: 3550308, locationCityName: 'São Paulo',
            listTransitionSeconds: 15, promoTransitionSeconds: 10, theme: 'DEFAULT', verticalLayout: false,
            showLogo: true, promotionalOnly: false, showNews: false });
          if (!content) return { display, credential, session };
          const id = ++sequence;
          const ean = `78900000${id}`;
          await prisma.store.create({ data: { id, cnpj: `0000000000${id}`, storeName: `Synthetic store ${id}` } });
          await erp.client.query('INSERT INTO produto (id, descricaocompleta) VALUES ($1, $2)', [id, `Synthetic product ${id}`]);
          await erp.client.query('INSERT INTO produtocomplemento VALUES ($1, $1, $1, 1, 30.00)', [id]);
          await erp.client.query('INSERT INTO produtoautomacao VALUES ($1, $1, $2, true)', [id, ean]);
          await erp.client.query(`INSERT INTO oferta (id, id_produto, id_loja, datainicio, datatermino, id_situacaooferta, preconormal, precooferta)
            VALUES ($1, $1, $1, CURRENT_DATE - 1, CURRENT_DATE + 1, 1, 30.00, 25.00)`, [id]);
          await erp.client.query('INSERT INTO connect.oferta VALUES ($1, $1, 19.90, true)', [id]);
          const imageHash = sha256(png);
          const image = await imageStorage.persist(imageHash, 'image/png', png);
          await prisma.displayProductImageCache.create({ data: { storeId: id, productId: id, ean, imageHash,
            storageKey: image.storageKey, sizeBytes: image.sizeBytes, mimeType: image.mimeType } });
          const listing = await prisma.displayProductListing.create({ data: { storeId: id, description: `Synthetic listing ${id}`,
            products: { create: { productId: id, highlight: true } } } });
          const listingAssignment = await prisma.displayProductListingAssignment.create({ data: { displayId: display.id, listingId: listing.id, position: 0 } });
          const assets = [];
          const assignments = [];
          for (const position of [1, 0]) {
            const playlist = await prisma.displayMediaPlaylist.create({ data: { title: `Synthetic playlist ${id}/${position}` } });
            assignments.push(await prisma.displayMediaPlaylistAssignment.create({ data: { displayId: display.id, playlistId: playlist.id,
              position, active: position === 0, scheduleType: 'WEEKLY', weekdays: [1, 2, 3, 4, 5, 6, 7] } }));
            for (const itemPosition of position === 0 ? [1, 0] : [0]) {
              const bytes = Buffer.concat([png, Buffer.from(`${id}-${position}-${itemPosition}`)]);
              const incoming = path.join(root, `upload-${randomUUID()}.png`);
              fs.writeFileSync(incoming, bytes);
              const stored = await mediaStorage.persistUpload({ path: incoming, originalname: 'oferta sintética.png', mimetype: 'image/png' }, 'IMAGE');
              const media = await prisma.displayMedia.create({ data: stored });
              await prisma.displayMediaPlaylistItem.create({ data: { playlistId: playlist.id, mediaId: media.id, position: itemPosition } });
              assets.push({ ...media, bytes, position, itemPosition, absolutePath: mediaStorage.resolveStorageKey(media.storageKey) });
            }
          }
          await prisma.display.update({ where: { id: display.id }, data: { contentRevision: { increment: 1 } } });
          return { display, credential, session, listing, listingAssignment, assets, assignments, id, imageHash,
            imageUrl: `/api/displays/content/product-images/${listing.id}/${id}/${imageHash}` };
        };
        const manifest = async (credential, query = {}, status = 200) => {
          let operation = http.get(manifestRoute).query(query);
          if (credential) operation = operation.auth(credential.deviceToken, { type: 'bearer' });
          const response = await operation.expect(status);
          validate('get', manifestRoute, response);
          if (status === 200) assert.equal(response.headers['cache-control'], 'private, no-store');
          return response.body;
        };
        const consume = async (credential, revision = null, productsRevision = null) => {
          const body = await client.getDisplayContentManifest(credential, revision, productsRevision);
          validate('get', manifestRoute, { status: 200, body });
          return body;
        };
        const binary = async (url, route, credential, status = 200, headers = {}) => {
          const response = await http.get(url).auth(credential.deviceToken, { type: 'bearer' }).set(headers)
            .buffer(true).parse(rawBuffer).expect(status);
          if (status !== 304) {
            const mime = response.headers['content-type'].split(';')[0];
            assert.equal(specification.paths[route].get.responses[status].content[mime].schema.format, 'binary');
            assert.ok(Buffer.isBuffer(response.body));
          }
          return response;
        };
        const denied = async (url, route, credential, status, code, headers = {}) => {
          let operation = http.get(url).set(headers);
          if (credential) operation = operation.auth(credential.deviceToken, { type: 'bearer' });
          const response = await operation.expect(status);
          validate('get', route, response);
          if (code) assert.equal(response.body.code, code);
          assertNoStoragePath(response.body);
        };
        const native = async (context) => createContentFixture(context, { apiUrl });
        const active = async (app, credential) => {
          const state = await app.store.loadProgrammingState();
          return { state, manifest: await app.store.loadManifest('active', state.active?.revision, credential.displayId),
            products: await app.products.loadActiveProductSnapshot() };
        };

        await t.test('requires device authentication, valid path parameters and configured timezone', async () => {
          const a = await scenario('Synthetic unconfigured content TV', { location: false, content: false });
          assert.equal((await manifest(null, {}, 401)).code, 'display_credential_missing');
          await manifest({ deviceToken: tokens.editor }, {}, 401);
          assert.equal((await manifest(a.credential, {}, 404)).code, 'display_content_timezone_missing');
          await denied('/api/displays/content/media/invalid', mediaRoute, a.credential, 400);
          await denied(`/api/displays/content/product-images/${randomUUID()}/invalid/abc`, imageRoute, a.credential, 400);
          const pg = system.app.get(PgService);
          const privileges = (await pg.query(`SELECT current_setting('transaction_read_only') AS read_only,
            has_schema_privilege(current_user, 'public', 'CREATE') AS can_create,
            has_table_privilege(current_user, 'produto', 'INSERT') AS can_insert`)).rows[0];
          assert.deepEqual(privileges, { read_only: 'on', can_create: false, can_insert: false });
          await assert.rejects(pg.query('INSERT INTO produto (id) VALUES (-1)'), { code: '25006' });
        });

        await t.test('the real API manifest and downloads become ACTIVE in the TV filesystem and SQLite', async (context) => {
          const a = await scenario('Synthetic cache bridge TV');
          const body = await consume(a.credential);
          assert.equal(body.upToDate, false);
          assert.deepEqual(body.playlists.map((item) => item.order), [0, 1]);
          assert.deepEqual(body.playlists[0].items.map((item) => item.order), [0, 1]);
          assert.equal(body.playlists[1].active, false);
          const product = body.productListings[0].products[0];
          assert.deepEqual([product.precoNormal, product.precoOferta, product.precoConnect], ['30.00', '25.00', '19.90']);
          assert.equal(product.destaque, true);
          assertNoStoragePath(body);
          assert.ok(!JSON.stringify(body).includes(a.credential.deviceToken));
          const cache = await native(context);
          let app = cache.openApp();
          const result = await app.sync.synchronizeDisplayContent(a.credential);
          assert.equal(result.downloadedMediaCount, 3);
          assert.equal(result.downloadedProductImageCount, 1);
          const before = await active(app, a.credential);
          assert.equal(before.manifest.revision, body.revision);
          assert.equal(before.products.listings[0].products[0].precoConnect, '19.90');
          assert.deepEqual(fs.readFileSync(before.products.listings[0].products[0].localImagePath), png);
          app = cache.openApp();
          assert.deepEqual(await active(app, a.credential), before);
          assert.equal((await consume(a.credential, body.revision, body.productsRevision)).upToDate, true);
        });

        await t.test('product changes require a snapshot even at the same media revision and preserve legacy omission', async () => {
          const a = await scenario('Synthetic independent revisions TV');
          const before = await consume(a.credential);
          await erp.client.query('UPDATE connect.oferta SET precoconnect = 18.90 WHERE id = $1', [a.id]);
          snapshots.invalidate(a.listing.id);
          const after = await consume(a.credential, before.revision, before.productsRevision);
          assert.equal(after.upToDate, false);
          assert.equal(after.revision, before.revision);
          assert.notEqual(after.productsRevision, before.productsRevision);
          assert.equal(after.productListings[0].products[0].precoConnect, '18.90');
          assert.equal((await manifest(a.credential, { revision: String(before.revision) })).upToDate, true);
          assert.equal((await manifest(a.credential, { revision: 'not-an-integer' })).upToDate, false);
          assert.equal((await consume(a.credential, after.revision, after.productsRevision)).upToDate, true);
        });

        await t.test('media bytes, range and integrity metadata respect associations including inactive schedules', async () => {
          const a = await scenario('Synthetic binary media TV');
          const b = await scenario('Synthetic other media TV', { content: false });
          const asset = a.assets[0];
          const url = `/api/displays/content/media/${asset.id}`;
          const response = await binary(url, mediaRoute, a.credential);
          assert.deepEqual(response.body, asset.bytes);
          assert.equal(response.headers['x-content-sha256'], sha256(asset.bytes));
          assert.equal(response.headers['cache-control'], 'private, max-age=31536000, immutable');
          assert.equal(response.headers['content-disposition'], `inline; filename*=UTF-8''${encodeURIComponent(asset.originalName)}`);
          assert.equal(asset.position, 1, 'the existing media authorization includes inactive assignments');
          const range = await binary(url, mediaRoute, a.credential, 206, { Range: 'bytes=0-7' });
          assert.deepEqual(range.body, asset.bytes.subarray(0, 8));
          assert.equal(range.headers['content-range'], `bytes 0-7/${asset.bytes.length}`);
          await http.get(url).auth(a.credential.deviceToken, { type: 'bearer' }).set('Range', 'bytes=99999-').expect(416);
          await denied(url, mediaRoute, b.credential, 404, 'display_content_media_not_found');
          fs.writeFileSync(asset.absolutePath, Buffer.alloc(asset.bytes.length));
          assert.equal((await binary(url, mediaRoute, a.credential)).headers['x-content-sha256'], asset.sha256, 'the server checks size, not a new SHA on download');
          fs.writeFileSync(asset.absolutePath, Buffer.alloc(1));
          await denied(url, mediaRoute, a.credential, 404, 'display_content_media_file_not_found');
          fs.unlinkSync(asset.absolutePath);
          await denied(url, mediaRoute, a.credential, 404, 'display_content_media_file_not_found');
        });

        await t.test('product images require active listing membership before applying ETag and version checks', async () => {
          const a = await scenario('Synthetic product image TV');
          const b = await scenario('Synthetic other image TV', { content: false });
          const image = await binary(a.imageUrl, imageRoute, a.credential);
          assert.deepEqual(image.body, png);
          assert.equal(image.headers.etag, `"${a.imageHash}"`);
          assert.equal(image.headers['cache-control'], 'private, max-age=3600');
          assert.equal(image.headers['content-length'], String(png.length));
          await binary(a.imageUrl, imageRoute, a.credential, 304, { 'If-None-Match': image.headers.etag });
          await denied(a.imageUrl, imageRoute, null, 401, 'display_credential_missing', { 'If-None-Match': image.headers.etag });
          await denied(a.imageUrl, imageRoute, b.credential, 404, 'display_product_image_not_found', { 'If-None-Match': image.headers.etag });
          await denied(a.imageUrl.replace(a.imageHash, 'f'.repeat(64)), imageRoute, a.credential, 404, 'product_image_version_not_found');
          await denied(a.imageUrl.replace(`/${a.id}/`, '/999999/'), imageRoute, a.credential, 404, 'display_product_image_not_found');
          await prisma.displayProductListingAssignment.update({ where: { id: a.listingAssignment.id }, data: { active: false } });
          await denied(a.imageUrl, imageRoute, a.credential, 404, 'display_product_image_not_found', { 'If-None-Match': image.headers.etag });
          await prisma.displayProductListingAssignment.update({ where: { id: a.listingAssignment.id }, data: { active: true } });
          await prisma.displayProductListing.update({ where: { id: a.listing.id }, data: { status: 'INACTIVE' } });
          await denied(a.imageUrl, imageRoute, a.credential, 404, 'display_product_image_not_found');
        });

        await t.test('ERP failure preserves media delivery and the last ACTIVE product snapshot on the TV', async (context) => {
          const a = await scenario('Synthetic degraded products TV');
          const cache = await native(context);
          const app = cache.openApp();
          await app.sync.synchronizeDisplayContent(a.credential);
          const before = await active(app, a.credential);
          await erp.client.query('REVOKE SELECT ON produtocomplemento FROM pdt_catalog');
          try {
            snapshots.invalidate(a.listing.id);
            await prisma.display.update({ where: { id: a.display.id }, data: { contentRevision: { increment: 1 } } });
            const degraded = await consume(a.credential);
            assert.equal(degraded.productsAvailable, false);
            assert.equal(degraded.productListings, null);
            assert.equal(degraded.productsRevision, null);
            assert.equal(degraded.playlists.length, 2);
            await app.sync.synchronizeDisplayContent(a.credential);
            const after = await active(app, a.credential);
            assert.equal(after.manifest.revision, degraded.revision);
            assert.deepEqual(after.products, before.products);
          } finally { await erp.client.query('GRANT SELECT ON produtocomplemento TO pdt_catalog'); }
        });

        await t.test('an empty publication replaces programming and immediately removes media download authorization', async (context) => {
          const a = await scenario('Synthetic empty publication TV');
          const cache = await native(context);
          const app = cache.openApp();
          await app.sync.synchronizeDisplayContent(a.credential);
          const before = await active(app, a.credential);
          await prisma.displayMediaPlaylistAssignment.deleteMany({ where: { displayId: a.display.id } });
          await prisma.display.update({ where: { id: a.display.id }, data: { contentRevision: { increment: 1 } } });
          const empty = await consume(a.credential, before.manifest.revision, before.manifest.productsRevision);
          assert.equal(empty.upToDate, false);
          assert.deepEqual(empty.playlists, []);
          await app.sync.synchronizeDisplayContent(a.credential);
          assert.deepEqual((await active(app, a.credential)).manifest.playlists, []);
          await denied(`/api/displays/content/media/${a.assets[0].id}`, mediaRoute, a.credential, 404, 'display_content_media_not_found');
        });

        await t.test('unlink revokes all content endpoints even if their files remain on disk', async () => {
          const a = await scenario('Synthetic content revocation TV');
          await consume(a.credential);
          const device = await prisma.displayDevice.findUniqueOrThrow({ where: { id: a.session.deviceId } });
          await admin('post', `/${a.display.id}/unlink`, { expectedCredentialVersion: device.credentialVersion });
          assert.equal((await manifest(a.credential, {}, 401)).code, 'display_credential_invalid');
          await denied(`/api/displays/content/media/${a.assets[0].id}`, mediaRoute, a.credential, 401, 'display_credential_invalid');
          await denied(a.imageUrl, imageRoute, a.credential, 401, 'display_credential_invalid');
          await assert.rejects(client.getDisplayContentManifest(a.credential, null, null), { status: 401, code: 'display_credential_invalid' });
          assert.equal(fs.existsSync(a.assets[0].absolutePath), true);
        });
        assert.equal(externalHttpAttempts, 0, 'all image reads use synthetic local cache; no Mobilesim HTTP was called');
      } finally { await system.close(); }
    });
  } finally {
    try { await fixture?.close(); }
    finally {
      assert.equal(path.dirname(fs.realpathSync(root)), temporaryParent);
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});
