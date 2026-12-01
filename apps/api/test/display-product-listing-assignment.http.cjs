const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { ConfigService } = require('@nestjs/config');
const { displayProductListingAssignmentOpenApi } = require('../scripts/display-product-listing-assignment-openapi.cjs');
const { DisplayProductListingAssignmentController } = require('../src/display/display-product-listing.controller');
const { DisplayProductListingAssignmentService } = require('../src/display/display-product-listing.service');
const { DisplayProductSnapshotService } = require('../src/display-product-listing/display-product-snapshot.service');

const root = '/api/displays/{displayId}/product-listings';
const available = root + '/available';
const order = root + '/order';
const assignment = root + '/{assignmentId}';
const active = assignment + '/active';

async function seed(prisma) {
  const grants = {
    reader: ['displays:consultar'],
    editor: ['displays:editar'],
    catalog: ['display-product-listings:consultar'],
    selector: ['displays:consultar', 'display-product-listings:consultar'],
    publisher: ['displays:editar', 'display-product-listings:consultar'],
  };
  const seeded = await seedUsers(prisma, Object.keys(grants));
  for (const [role, codes] of Object.entries(grants)) {
    for (const code of codes) {
      const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
      await prisma.userPermission.create({ data: { userId: seeded.users[role].id, permissionId: permission.id } });
    }
  }
  return seeded;
}

test('Display product listing links preserve permission combinations, order and independent product revisions', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [DisplayProductListingAssignmentController],
        providers: [DisplayProductListingAssignmentService],
        seed,
      });
      try {
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await displayProductListingAssignmentOpenApi());
        const { prisma } = system;
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          tokens[role] = (await http.post('/api/auth/login')
            .send({ email: user.email, password: system.password }).expect(201)).body.accessToken;
        }
        const local = await prisma.store.create({ data: { id: 8801, cnpj: '00000000008801', storeName: 'Synthetic local store' } });
        const remote = await prisma.store.create({ data: {
          id: 8802, cnpj: '00000000008802', activeStatus: false, storeName: null, description: null,
        } });
        const main = await prisma.display.create({ data: { name: 'Synthetic Display', storeId: local.id } });
        const other = await prisma.display.create({ data: { name: 'Synthetic Display without store' } });
        const alpha = await prisma.displayProductListing.create({ data: {
          storeId: remote.id, description: 'Alpha promo',
          products: { create: [{ productId: 10, highlight: true }, { productId: 20, highlight: false }] },
        } });
        const beta = await prisma.displayProductListing.create({ data: { storeId: local.id, description: 'Beta promo' } });
        const inactive = await prisma.displayProductListing.create({ data: {
          storeId: local.id, description: 'Inactive promo', status: 'INACTIVE',
        } });

        const call = async (method, route, status, { displayId = main.id, assignmentId, role, body, query } = {}) => {
          const req = http[method](route.replace('{displayId}', displayId).replace('{assignmentId}', assignmentId ?? 'invalid'));
          if (role) req.auth(tokens[role], { type: 'bearer' });
          if (body !== undefined) req.send(body);
          if (query) req.query(query);
          const response = await req.expect(status);
          validate(method, route, response);
          return response.body;
        };
        const list = (displayId = main.id) => call('get', root, 200, { displayId, role: 'reader' });
        const browse = (query, status = 200) => call('get', available, status, { query, role: 'selector' });
        const create = (listingId, status = 201, options = {}) => call('post', root, status, {
          role: 'publisher', displayId: options.displayId, body: { listingId, ...options.body },
        });
        const edit = (method, route, status, options) => call(method, route, status, { role: 'editor', ...options });
        const positions = result => result.items.map(row => [row.id, row.position]);
        const revisions = async displayId => {
          const row = await prisma.display.findUniqueOrThrow({ where: { id: displayId } });
          return [row.configurationRevision, row.contentRevision];
        };

        await t.test('all six operations enforce their single or combined grants before validation', async () => {
          for (const [method, route, rejectedRoles] of [
            ['get', root, ['catalog', 'editor']],
            ['get', available, ['reader', 'catalog', 'publisher']],
            ['post', root, ['editor', 'catalog', 'selector']],
            ['patch', order, ['reader', 'catalog']],
            ['patch', active, ['reader', 'catalog']],
            ['delete', assignment, ['reader', 'catalog']],
          ]) {
            await call(method, route, 401, { displayId: 'invalid' });
            for (const role of rejectedRoles) await call(method, route, 403, { role, displayId: 'invalid' });
          }
          await call('get', root, 400, { role: 'reader', displayId: 'invalid' });
          assert.equal((await call('get', root, 404, { role: 'reader', displayId: randomUUID() })).code, 'display_not_found');
          assert.deepEqual(await list(other.id), { displayId: other.id, displayStoreId: null, items: [] });
          assert.equal(await prisma.displayProductListingAssignment.count(), 0);
        });

        await t.test('available lists use a trimmed search, paginate and distinguish the two stores', async () => {
          const page = await browse({ description: '  PrOmO  ', page: 1, pageSize: 1 });
          assert.deepEqual([page.total, page.page, page.pageSize, page.displayStoreId], [2, 1, 1, local.id]);
          assert.equal(page.items[0].id, alpha.id);
          assert.equal(page.items[0].productCount, 2);
          assert.deepEqual(page.items[0].store, { id: remote.id, activeStatus: false, storeName: null, description: null });
          assert.equal('highlightCount' in page.items[0], false);
          const next = await browse({ description: 'promo', page: 2, pageSize: 1 });
          assert.equal(next.items[0].id, beta.id);
          assert.equal(next.items[0].store.description, '');
          assert.deepEqual((await browse({ description: 'different keyword' })).items, []);
          await browse({ pageSize: 51 }, 400);
          await browse({ page: 0 }, 400);
        });

        let alphaId, betaId, otherId;
        await t.test('create appends active lists, rejects duplicates and excludes both linked states from availability', async () => {
          assert.equal((await create(inactive.id, 400)).code, 'display_product_listing_inactive');
          assert.equal((await create(randomUUID(), 404)).code, 'display_product_listing_not_found');
          const first = await create(alpha.id, 201, { body: { active: null } });
          alphaId = first.items[0].id;
          assert.equal(first.items[0].active, true);
          assert.equal(first.items[0].listing.highlightCount, 1);
          assert.equal(first.items[0].listing.storeId, remote.id);
          const second = await create(beta.id, 201, { body: { active: false } });
          betaId = second.items[1].id;
          assert.deepEqual(positions(second), [[alphaId, 0], [betaId, 1]]);
          assert.equal(second.items[1].active, false);
          assert.equal((await create(alpha.id, 409)).code, 'display_product_listing_already_assigned');
          assert.deepEqual((await browse()).items, []);
          otherId = (await create(alpha.id, 201, { displayId: other.id })).items[0].id;
          assert.notEqual(otherId, alphaId);
        });

        await t.test('order includes inactive links and activity remains separate from catalog status', async () => {
          await prisma.displayProductListing.update({ where: { id: alpha.id }, data: { status: 'INACTIVE' } });
          const toggle = value => edit('patch', active, 200, { assignmentId: alphaId, body: { active: value } });
          await toggle(false);
          const enabled = await toggle(true);
          assert.equal(enabled.items[0].active, true);
          assert.equal(enabled.items[0].listing.status, 'INACTIVE');
          await edit('patch', active, 400, { assignmentId: alphaId, body: { active: 'false' } });
          assert.equal((await edit('patch', active, 404, {
            assignmentId: otherId, body: { active: false },
          })).code, 'display_product_listing_assignment_not_found');

          await prisma.displayProductListingAssignment.update({ where: { id: betaId }, data: { position: 7 } });
          const before = await list();
          for (const assignmentIds of [[alphaId], [alphaId, otherId]]) {
            assert.equal((await edit('patch', order, 400, { body: { assignmentIds } })).code, 'display_product_listing_invalid_order');
          }
          for (const assignmentIds of [[], [alphaId, alphaId]]) await edit('patch', order, 400, { body: { assignmentIds } });
          assert.deepEqual(await list(), before);
          const sorted = await edit('patch', order, 200, { body: { assignmentIds: [betaId, alphaId] } });
          assert.deepEqual(positions(sorted), [[betaId, 0], [alphaId, 1]]);
          assert.deepEqual(positions(await list(other.id)), [[otherId, 0]]);
        });

        await t.test('unlink rolls back on a position constraint and preserves both catalog and foreign links', async () => {
          const before = await list();
          assert.equal((await edit('delete', assignment, 404, { assignmentId: otherId })).code,
            'display_product_listing_assignment_not_found');
          await fixture.client.query('ALTER TABLE "DisplayProductListingAssignment" ADD CONSTRAINT "test_nonnegative_position" CHECK (position >= 0)');
          try {
            await edit('delete', assignment, 500, { assignmentId: betaId });
            assert.deepEqual(await list(), before);
          } finally {
            await fixture.client.query('ALTER TABLE "DisplayProductListingAssignment" DROP CONSTRAINT "test_nonnegative_position"');
          }
          assert.deepEqual(positions(await edit('delete', assignment, 200, { assignmentId: betaId })), [[alphaId, 0]]);
          assert.deepEqual((await edit('delete', assignment, 200, { assignmentId: alphaId })).items, []);
          assert.equal(await prisma.displayProductListing.count(), 3);
          assert.equal(await prisma.displayProductListingItem.count(), 2);
          assert.deepEqual(positions(await list(other.id)), [[otherId, 0]]);
          assert.deepEqual(await revisions(main.id), [main.configurationRevision, main.contentRevision]);
        });

        await t.test('adding, sorting and toggling update the product snapshot hash without editing Display revisions', async () => {
          let externalCalls = 0;
          const unexpected = () => { externalCalls++; throw new Error('Empty lists should not access the ERP or images'); };
          const snapshotService = new DisplayProductSnapshotService(prisma,
            { query: unexpected }, { getProductImageForStore: unexpected }, new ConfigService());
          const snapshot = () => snapshotService.getDisplaySnapshot(main.id);
          const before = await snapshot();
          const gamma = await prisma.displayProductListing.create({ data: { storeId: remote.id, description: 'Gamma' } });
          await Promise.all([create(beta.id), create(gamma.id)]);
          const linked = await snapshot();
          assert.deepEqual(linked.listings.map(row => row.order), [0, 1]);
          assert.deepEqual(new Set(linked.listings.map(row => row.id)), new Set([beta.id, gamma.id]));
          assert.notEqual(linked.revision, before.revision);
          const reversedIds = linked.listings.map(row => row.assignmentId).reverse();
          await edit('patch', order, 200, { body: { assignmentIds: reversedIds } });
          const reversed = await snapshot();
          assert.deepEqual(reversed.listings.map(row => row.assignmentId), reversedIds);
          assert.notEqual(reversed.revision, linked.revision);
          await edit('patch', active, 200, { assignmentId: reversedIds[0], body: { active: false } });
          const muted = await snapshot();
          assert.deepEqual(muted.listings.map(row => row.assignmentId), [reversedIds[1]]);
          assert.notEqual(muted.revision, reversed.revision);
          const remainingListing = reversed.listings[1].id;
          await prisma.displayProductListing.update({ where: { id: remainingListing }, data: { status: 'INACTIVE' } });
          assert.equal((await snapshot()).revision, before.revision);
          assert.deepEqual(await revisions(main.id), [main.configurationRevision, main.contentRevision]);
          assert.equal(externalCalls, 0);
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
