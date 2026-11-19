const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { mkdtemp, readFile, realpath, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const request = require('supertest');
const axios = require('axios');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { HttpService } = require('@nestjs/axios');
const { PgService } = require('../src/db/pg/pg.service');
const { DisplayProductListingController } = require('../src/display-product-listing/display-product-listing.controller');
const { DisplayProductListingService } = require('../src/display-product-listing/display-product-listing.service');
const { DisplayProductSnapshotService } = require('../src/display-product-listing/display-product-snapshot.service');
const { DisplayProductImageService } = require('../src/display-product-listing/display-product-image.service');
const { DisplayProductImageStorage, FilesystemDisplayProductImageStorage } = require('../src/display-product-listing/display-product-image.storage');
const { displayProductListingCatalogOpenApi } = require('../scripts/display-product-listing-catalog-openapi.cjs');

const root = '/api/display-product-listings';
const search = root + '/products/search';
const merchandising = root + '/merchandising';
const detail = root + '/{id}';
const items = detail + '/products';
const filtered = items + '/select-filtered';
const highlight = items + '/{productId}';
const image = highlight + '/image';
const storeId = 8861;
const otherStoreId = 8862;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK1kAAAAASUVORK5CYII=', 'base64');

async function seed(prisma) {
  const roles = {
    reader: 'display-product-listings:consultar', displayReader: 'displays:consultar',
    editor: 'display-product-listings:gerenciar', displayEditor: 'displays:editar',
  };
  const seeded = await seedUsers(prisma, Object.keys(roles));
  for (const [role, code] of Object.entries(roles)) {
    const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
    await prisma.userPermission.create({ data: { userId: seeded.users[role].id, permissionId: permission.id } });
  }
  for (const id of [storeId, otherStoreId]) {
    await prisma.store.create({ data: { id, cnpj: '0000000000' + id, storeName: 'Synthetic store ' + id } });
  }
  return seeded;
}

async function seedErp(erp) {
  await erp.client.query(await readFile(path.join(__dirname, 'support/display-product-catalog.sql'), 'utf8'));
  await erp.client.query(`
    INSERT INTO produto (id, descricaocompleta, mercadologico1, mercadologico2) VALUES
      (101, 'Alpha synthetic', 1, 11), (102, 'Beta synthetic', 1, 12),
      (103, 'Inactive synthetic', 2, 21), (104, 'Other store product', 2, 21);
    INSERT INTO produtolojavirtual VALUES (101, 101, '  Oferta Alpha  ');
    INSERT INTO produtoautomacao VALUES (101, 101, 7890101, true);
    INSERT INTO mercadologico (id, nivel, descricao, mercadologico1, mercadologico2) VALUES
      (1, 1, 'Groceries', 1, NULL), (2, 1, 'Other', 2, NULL),
      (11, 2, 'Group Alpha', 1, 11), (12, 2, 'Group Beta', 1, 12), (21, 2, 'Group Other', 2, 21);
    REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    GRANT USAGE ON SCHEMA public, connect TO pdt_catalog;
    GRANT SELECT ON ALL TABLES IN SCHEMA public, connect TO pdt_catalog;
  `);
  await erp.client.query('INSERT INTO produtocomplemento VALUES (101,101,$1,1,30),(102,102,$1,1,11),(103,103,$1,0,9),(104,104,$2,1,20)', [storeId, otherStoreId]);
  await erp.client.query('INSERT INTO oferta VALUES (101,101,$1,CURRENT_DATE - 1,CURRENT_DATE + 1,1,29.90,24.90,10)', [storeId]);
  await erp.client.query('INSERT INTO connect.oferta VALUES (101,101,19.90,true)');
}

function parseBytes(response, callback) {
  const chunks = [];
  response.on('data', chunk => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
  response.on('error', callback);
}

test('Display product listing catalog across real HTTP, PDT PostgreSQL and read-only ERP', { timeout: 180000 }, async t => {
  const parent = await realpath(tmpdir());
  const prefix = 'pdt-product-listing-http-';
  const fixture = await createPostgresFixture();
  let storageRoot;
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('display_erp');
    await seedErp(erp);
    storageRoot = await mkdtemp(path.join(parent, prefix));
    await withEnvironment({
      ...fixtureEnvironment(fixture),
      PG_DATABASE_DATABASE: erp.database,
      PDT_STORAGE_PATH: storageRoot,
      PRODUCT_IMAGE_CACHE_TTL_SECONDS: '86400',
      PRODUCT_IMAGE_CLIENT_CACHE_SECONDS: '3600',
      PRODUCT_IMAGE_MAX_BYTES: '10485760',
    }, async () => {
      let externalCalls = 0;
      const system = await createAuthenticatedApplication({
        controllers: [DisplayProductListingController],
        providers: [
          DisplayProductListingService, DisplayProductSnapshotService, DisplayProductImageService,
          { provide: DisplayProductImageStorage, useClass: FilesystemDisplayProductImageStorage },
          { provide: HttpService, useValue: new HttpService(axios.create({ adapter: async () => {
            externalCalls++;
            throw new Error('External image provider is outside this fixture');
          } })) },
        ],
        seed,
      });
      try {
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await displayProductListingCatalogOpenApi());
        const { prisma } = system;
        const pg = system.app.get(PgService);
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          tokens[role] = (await http.post('/api/auth/login')
            .send({ email: user.email, password: system.password }).expect(201)).body.accessToken;
        }
        let listing;
        const operation = (method, route, { role, id = listing?.id, productId = 101 } = {}) => {
          const req = http[method](route.replace('{id}', id ?? 'invalid').replace('{productId}', productId));
          return role ? req.auth(tokens[role], { type: 'bearer' }) : req;
        };
        const json = async (method, route, status, options = {}) => {
          const req = operation(method, route, options);
          if (options.body !== undefined) req.send(options.body);
          if (options.query) req.query(options.query);
          const response = await req.expect(status);
          validate(method, route, response);
          return response.body;
        };
        const read = (route, options, status = 200) => json('get', route, status, { role: 'reader', ...options });
        const write = (method, route, status, options) => json(method, route, status, { role: 'editor', ...options });
        const summary = () => read(detail, { query: { includeProducts: 0 } });
        const add = (productIds, status = 201) => write('post', items, status, { body: { productIds } });
        const select = (body, status = 201) => write('post', filtered, status, { body });

        await t.test('the twelve routes check JWT and the read or write grant', async () => {
          for (const [method, route] of [
            ['get', root], ['get', search], ['get', merchandising], ['get', detail], ['get', image],
            ['post', root], ['patch', detail], ['delete', detail], ['post', items], ['delete', items],
            ['post', filtered], ['patch', highlight],
          ]) {
            await json(method, route, 401);
            await json(method, route, 403, { role: method === 'get' ? 'editor' : 'reader' });
          }
          const privileges = (await pg.query(`SELECT current_user,
            has_table_privilege(current_user, 'produto', 'SELECT') AS can_read,
            has_table_privilege(current_user, 'produto', 'INSERT') AS can_insert,
            has_table_privilege(current_user, 'produto', 'UPDATE') AS can_update,
            has_table_privilege(current_user, 'produto', 'DELETE') AS can_delete`)).rows[0];
          assert.deepEqual(privileges, { current_user: 'pdt_catalog', can_read: true, can_insert: false, can_update: false, can_delete: false });
        });

        await t.test('catalog creation and pagination use PDT metadata and support both permission aliases', async () => {
          assert.equal((await write('post', root, 404, { body: { storeId: 99999, description: 'Missing store' } })).code,
            'display_product_listing_store_not_found');
          await write('post', root, 400, { body: { storeId, description: '   ' } });
          listing = await write('post', root, 201, { role: 'displayEditor', body: { storeId, description: '  Synthetic list  ' } });
          await write('post', root, 201, { body: { storeId: otherStoreId, description: 'Synthetic inactive list', status: 'INACTIVE' } });
          assert.equal(listing.description, 'Synthetic list');
          assert.equal(listing.status, 'ACTIVE');
          assert.equal('cnpj' in listing.store, false);
          assert.deepEqual(await summary(), listing);
          assert.deepEqual((await read(detail)).products, []);
          assert.deepEqual(await read(root, { role: 'displayReader', query: { storeId, status: 'ACTIVE', description: '  list  ', pageSize: 1 } }),
            { items: [listing], total: 1, page: 1, pageSize: 1 });
          await read(root, { query: { pageSize: 101 } }, 400);
        });

        await t.test('search and merchandising use the active product scope of the ERP store', async () => {
          const page = await read(search, { query: { storeId, merchandisingPaths: '1', pageSize: 1 } });
          assert.equal(page.total, 2);
          const alpha = page.items[0];
          assert.equal(alpha.idProduto, 101);
          assert.equal(alpha.descricaoLojaVirtual, 'Oferta Alpha');
          assert.deepEqual([alpha.precoNormal, alpha.precoOferta, alpha.precoConnect], ['29.90', '24.90', '19.90']);
          assert.equal(alpha.merchandising.length, 5);
          assert.equal(alpha.merchandisingPath, '1.11...');
          assert.equal((await read(search, { query: { storeId, barcode: '0007890101' } })).items[0].idProduto, 101);
          assert.equal((await read(search, { query: { storeId: otherStoreId } })).items[0].idProduto, 104);
          assert.equal((await read(search, { query: { storeId, selectedOnly: true } }, 400)).code,
            'display_product_listing_selected_filter_requires_listing');
          assert.equal((await read(search, { query: { storeId: otherStoreId, listingId: listing.id } }, 400)).code,
            'display_product_listing_store_mismatch');
          assert.deepEqual((await read(merchandising, { query: { storeId, level: 1 } })).items.map(row => row.code), [1]);
          const level = await read(merchandising, { query: { storeId, level: 2, merchandising1: 1 } });
          assert.deepEqual(level.parentPath, [1]);
          assert.deepEqual(level.items.map(row => row.path), ['1.11', '1.12']);
          assert.equal((await read(merchandising, { query: { storeId, level: 2 } }, 400)).code,
            'display_product_listing_invalid_merchandising_path');
        });

        await t.test('item batches are atomic, retryable and retain unavailable selections in detail', async () => {
          const rejected = await add([101, 103], 400);
          assert.equal(rejected.code, 'display_product_listing_products_unavailable');
          assert.deepEqual(rejected.invalidProductIds, [103]);
          assert.equal((await summary()).productCount, 0);
          assert.deepEqual(await add([101]), { requested: 1, added: 1, alreadySelected: 0 });
          assert.deepEqual(await add(['101']), { requested: 1, added: 0, alreadySelected: 1 });
          await add([101, '101'], 400);
          assert.deepEqual(await select({ storeId, merchandisingPaths: ['1'] }), { matched: 2, added: 1, alreadySelected: 1 });
          assert.deepEqual(await select({ storeId, merchandisingPaths: ['1'] }), { matched: 2, added: 0, alreadySelected: 2 });
          await select({ storeId: otherStoreId }, 400);
          await erp.client.query('UPDATE produtocomplemento SET id_situacaocadastro = 0 WHERE id_produto = 102');
          try {
            const value = await read(detail);
            assert.equal(value.productCount, 2);
            assert.deepEqual(value.products[1], { idProduto: 102, selected: true, highlight: false, availableForStore: false });
            const chosen = await read(search, { query: { storeId, listingId: listing.id, selectedOnly: 1 } });
            assert.deepEqual(chosen.items.map(row => [row.idProduto, row.selected]), [[101, true]]);
            const remove = () => write('delete', items, 200, { body: { productIds: [102] } });
            assert.deepEqual(await remove(), { requested: 1, removed: 1 });
            assert.deepEqual(await remove(), { requested: 1, removed: 0 });
          } finally {
            await erp.client.query('UPDATE produtocomplemento SET id_situacaocadastro = 1 WHERE id_produto = 102');
          }
          await erp.client.query('REVOKE SELECT ON produtocomplemento FROM pdt_catalog');
          try {
            await select({ storeId }, 500);
            assert.equal((await summary()).productCount, 1);
          } finally {
            await erp.client.query('GRANT SELECT ON produtocomplemento TO pdt_catalog');
          }
        });

        await t.test('preview serves cached bytes and highlights require an available image', async () => {
          const hash = createHash('sha256').update(png).digest('hex');
          const storage = system.app.get(DisplayProductImageStorage);
          const stored = await storage.persist(hash, 'image/png', png);
          await prisma.displayProductImageCache.create({ data: {
            storeId, productId: 101, ean: '7890101', imageHash: hash,
            storageKey: stored.storageKey, sizeBytes: stored.sizeBytes, mimeType: stored.mimeType,
          } });
          const binary = () => operation('get', image, { role: 'reader' }).buffer(true).parse(parseBytes);
          const response = await binary().expect(200).expect('Content-Type', 'image/png')
            .expect('Cache-Control', 'private, max-age=3600').expect('ETag', '"' + hash + '"');
          assert.deepEqual(response.body, png);
          const part = await binary().set('Range', 'bytes=0-2').expect(206).expect('Content-Range', 'bytes 0-2/' + png.length);
          assert.deepEqual(part.body, png.subarray(0, 3));
          await binary().set('If-None-Match', '"' + hash + '"').expect(304);
          await binary().set('Range', 'bytes=999-').expect(416);
          assert.equal((await read(image, { productId: 102 }, 404)).code, 'product_image_ean_unavailable');
          await add([102]);
          assert.equal((await write('patch', highlight, 400, { productId: 102, body: { highlight: true } })).code,
            'display_product_highlight_requires_image');
          await write('patch', highlight, 404, { productId: 999, body: { highlight: false } });
          assert.deepEqual(await write('patch', highlight, 200, { body: { highlight: true } }),
            { listingId: listing.id, productId: 101, highlight: true });
          assert.equal((await read(detail)).products[0].highlight, true);
          await write('patch', highlight, 200, { body: { highlight: false } });
          assert.equal(externalCalls, 0);
        });

        await t.test('store changes require confirmation, clean atomically and preserve linked Displays', async () => {
          const patch = (body, status) => write('patch', detail, status, { body });
          const before = await summary();
          assert.equal((await patch({}, 400)).code, 'display_product_listing_empty_update');
          const conflict = await patch({ storeId: otherStoreId }, 409);
          assert.equal(conflict.code, 'display_product_listing_store_change_requires_clear');
          assert.equal(conflict.productCount, 2);
          await fixture.client.query(`
            CREATE FUNCTION reject_listing_store_change() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN RAISE EXCEPTION 'synthetic store change failure'; END $$;
            CREATE TRIGGER reject_listing_store_change BEFORE UPDATE ON "DisplayProductListing"
            FOR EACH ROW EXECUTE FUNCTION reject_listing_store_change();
          `);
          try {
            await patch({ storeId: otherStoreId, clearProductsOnStoreChange: true }, 500);
            assert.deepEqual(await summary(), before);
          } finally {
            await fixture.client.query('DROP TRIGGER reject_listing_store_change ON "DisplayProductListing"');
          }
          const display = await prisma.display.create({ data: { name: 'Synthetic linked Display' } });
          const link = await prisma.displayProductListingAssignment.create({ data: {
            displayId: display.id, listingId: listing.id, position: 0, active: false,
          } });
          const changed = await patch({ storeId: otherStoreId, clearProductsOnStoreChange: true }, 200);
          assert.equal(changed.storeId, otherStoreId);
          assert.equal(changed.productCount, 0);
          assert.deepEqual(await prisma.displayProductListingAssignment.findUnique({ where: { id: link.id } }), link);
          assert.equal((await write('delete', detail, 409)).code, 'display_product_listing_in_use');
          await prisma.displayProductListingAssignment.delete({ where: { id: link.id } });
          await add([104]);
          assert.deepEqual(await write('delete', detail, 200), { id: listing.id, deleted: true });
          await read(detail, { id: listing.id }, 404);
          await read(detail, { id: randomUUID() }, 404);
          assert.equal(await prisma.displayProductListingItem.count({ where: { listingId: listing.id } }), 0);
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    try { await fixture.close(); }
    finally {
      if (storageRoot) {
        const resolved = await realpath(storageRoot);
        assert.equal(path.dirname(resolved), parent);
        assert.ok(path.basename(resolved).startsWith(prefix));
        await rm(resolved, { recursive: true, force: true });
      }
    }
  }
});
