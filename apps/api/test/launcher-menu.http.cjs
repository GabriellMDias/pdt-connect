const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { launcherMenuOpenApi } = require('../scripts/launcher-menu-openapi.cjs');
const { LauncherMenuController } = require('../src/launcher-menu/launcher-menu.controller');
const { LauncherMenuService } = require('../src/launcher-menu/launcher-menu.service');

test('launcher menu preserves shared authorization, hierarchy and deletion integrity', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [LauncherMenuController], providers: [LauncherMenuService],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['viewer', 'reports', 'dashboards', 'inactive']);
          result.users.admin = await prisma.user.create({ data: { id: 0, name: 'Synthetic admin', email: 'admin@example.invalid',
            password: result.users.viewer.password, codigoUsuarioVrMaster: 0, activeStatus: true } });
          await prisma.store.create({ data: { id: 9101, cnpj: 'synthetic-menu-store' } });
          for (const role of ['reports', 'dashboards']) {
            const permission = await prisma.permission.upsert({ where: { code: role + ':manter' }, update: { active: true },
              create: { code: role + ':manter', label: 'Synthetic ' + role } });
            await prisma.userPermission.create({ data: { userId: result.users[role].id, permissionId: permission.id, storeId: role === 'reports' ? 9101 : null } });
          }
          return result;
        },
      });
      try {
        const { prisma, users } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await launcherMenuOpenApi());
        const root = '/api/launcher-menu/sections', item = root + '/{id}';
        const missingId = '00000000-0000-4000-8000-000000000001';
        const tokens = {};
        for (const [role, user] of Object.entries(users).filter(([role]) => role !== 'inactive')) {
          tokens[role] = (await http.post('/api/auth/login').send({ email: user.email, password: system.password }).expect(201)).body.accessToken;
        }
        const call = async (method, route = root, { id = missingId, body, role = 'reports', status = method === 'post' ? 201 : 200 } = {}) => {
          const operation = http[method](route.replace('{id}', encodeURIComponent(id)));
          if (role) operation.auth(tokens[role], { type: 'bearer' });
          if (body !== undefined) operation.send(body);
          const response = await operation.expect(status); validate(method, route, response); return response.body;
        };
        const create = (overrides = {}, options = {}) => call('post', root, { body: { label: 'Synthetic section', iconKey: 'assessment', sortOrder: 0, ...overrides }, ...options });
        const patch = (id, body, options = {}) => call('patch', item, { id, body, ...options });
        t.beforeEach(async () => {
          await prisma.reportLauncher.deleteMany(); await prisma.dashboardLauncher.deleteMany();
          await prisma.launcherMenuSection.deleteMany(); await prisma.report.deleteMany(); await prisma.dashboard.deleteMany();
        });

        await t.test('all four operations reject missing, invalid and deactivated identities before persistence', async () => {
          for (const [method, route] of [['get', root], ['post', root], ['patch', item], ['delete', item]]) {
            await call(method, route, { role: null, status: 401 });
            const response = await http[method](route.replace('{id}', missingId)).auth('synthetic-invalid-token', { type: 'bearer' }).expect(401);
            validate(method, route, response);
          }
          await prisma.user.update({ where: { id: users.reports.id }, data: { activeStatus: false } });
          try { await call('get', root, { status: 401 }); }
          finally { await prisma.user.update({ where: { id: users.reports.id }, data: { activeStatus: true } }); }
          assert.equal(await prisma.launcherMenuSection.count(), 0);
        });

        await t.test('listing needs only JWT, while either active maintenance grant permits shared global writes', async () => {
          assert.deepEqual(await call('get', root, { role: 'viewer' }), []);
          for (const [method, route] of [['post', root], ['patch', item], ['delete', item]]) await call(method, route, { role: 'viewer', id: 'invalid', status: 403 });
          const section = await create({}, { role: 'reports' });
          assert.equal((await patch(section.id, { label: 'Shared update' }, { role: 'dashboards' })).label, 'Shared update');
          assert.equal((await call('get', root, { role: 'viewer' })).length, 1);
          await prisma.permission.update({ where: { code: 'reports:manter' }, data: { active: false } });
          try {
            await create({}, { status: 403 });
            await create({ label: 'Admin bypass' }, { role: 'admin' });
          } finally { await prisma.permission.update({ where: { code: 'reports:manter' }, data: { active: true } }); }
          await call('delete', item, { id: section.id, role: 'dashboards' });
        });

        await t.test('creation trims labels, generates identity, accepts static and dynamic parents and lists in order', async () => {
          const rootSection = await create({ label: '  A root  ', sortOrder: -1, id: missingId, key: 'ignored-key', extra: true });
          assert.equal(rootSection.label, 'A root'); assert.equal(rootSection.parentMenuKey, null);
          assert.notEqual(rootSection.id, missingId); assert.equal(rootSection.key, 'menu-section:' + rootSection.id);
          const first = await create({ label: 'B static', parentMenuKey: 'settings.registration' });
          const child = await create({ label: 'C child', parentMenuKey: rootSection.key });
          assert.equal(child.parentMenuKey, rootSection.key);
          assert.deepEqual((await call('get')).map(section => section.id), [rootSection.id, first.id, child.id]);
          assert.equal((await create({ parentMenuKey: '' })).parentMenuKey, null);
          assert.equal((await create({ parentMenuKey: null })).parentMenuKey, null);
        });

        await t.test('DTO bounds, unknown parents and UUID validation reject writes without changing existing sections', async () => {
          for (const body of [{}, { label: null }, { label: '' }, { label: '   ' }, { label: 'x'.repeat(161) },
            { iconKey: 'unknown' }, { sortOrder: null }, { sortOrder: '1' }, { sortOrder: 1.5 }, { sortOrder: -10001 }, { sortOrder: 10001 },
            { parentMenuKey: 1 }, { parentMenuKey: 'missing' }, { parentMenuKey: 'x'.repeat(101) }]) {
            if (Object.keys(body).length) await create(body, { status: 400 });
            else await call('post', root, { body, status: 400 });
          }
          assert.equal(await prisma.launcherMenuSection.count(), 0);
          for (const method of ['patch', 'delete']) {
            await call(method, item, { id: 'invalid', body: {}, status: 400 });
            await call(method, item, { body: {}, status: 404 });
          }
          await create({ sortOrder: -10000 }); await create({ sortOrder: 10000 });
        });

        await t.test('partial updates preserve identity and current null semantics while rejecting self and descendant cycles', async () => {
          const parent = await create({ parentMenuKey: 'settings' });
          const child = await create({ parentMenuKey: parent.key });
          for (const body of [{}, { label: null }, { ignored: true }]) {
            const updated = await patch(parent.id, body);
            for (const field of ['id', 'key', 'label', 'parentMenuKey', 'createdAt']) assert.equal(updated[field], parent[field]);
          }
          for (const parentMenuKey of [parent.key, child.key, 'missing']) await patch(parent.id, { parentMenuKey }, { status: 400 });
          await patch(parent.id, { label: '   ' }, { status: 400 });
          for (const body of [{ iconKey: null }, { sortOrder: null }]) await patch(parent.id, body, { status: 500 });
          const persisted = await prisma.launcherMenuSection.findUniqueOrThrow({ where: { id: parent.id } });
          assert.equal(persisted.iconKey, parent.iconKey); assert.equal(persisted.sortOrder, parent.sortOrder);
          assert.equal((await patch(parent.id, { label: '  Changed  ', parentMenuKey: null })).label, 'Changed');
          await patch(parent.id, { parentMenuKey: 'fiscal' });
          assert.equal((await patch(parent.id, { parentMenuKey: '' })).parentMenuKey, null);
        });

        await t.test('legacy orphan keys and icons remain listable, and a preexisting parent cycle cannot gain another child', async () => {
          const first = await create(); const second = await create(); const third = await create();
          await prisma.launcherMenuSection.update({ where: { id: first.id }, data: { parentMenuKey: second.key, iconKey: 'legacy-icon', sortOrder: 20000 } });
          await prisma.launcherMenuSection.update({ where: { id: second.id }, data: { parentMenuKey: first.key } });
          await patch(third.id, { parentMenuKey: first.key }, { status: 400 });
          await prisma.launcherMenuSection.update({ where: { id: third.id }, data: { parentMenuKey: 'orphan-key' } });
          const list = await call('get');
          assert.equal(list.find(section => section.id === first.id).iconKey, 'legacy-icon');
          assert.equal(list.find(section => section.id === third.id).parentMenuKey, 'orphan-key');
        });

        await t.test('deletion refuses children and both disabled launcher types, then removes only the empty section', async () => {
          const parent = await create(); const child = await create({ parentMenuKey: parent.key });
          await call('delete', item, { id: parent.id, status: 409 });
          assert.deepEqual(await call('delete', item, { id: child.id }), { id: child.id, deleted: true });
          const report = await prisma.report.create({ data: { key: 'synthetic-menu-report', name: 'Synthetic report', dataSource: 'PDT_CONNECT' } });
          await prisma.reportLauncher.create({ data: { launcherKey: 'synthetic-menu-launcher', reportId: report.id, parentMenuKey: parent.key, label: 'Synthetic report link', enabled: false } });
          await call('delete', item, { id: parent.id, status: 409 }); await prisma.reportLauncher.deleteMany();
          const dashboard = await prisma.dashboard.create({ data: { key: 'synthetic-menu-dashboard', name: 'Synthetic dashboard', dataSource: 'PDT_CONNECT', permissionCode: 'synthetic:menu-dashboard' } });
          await prisma.dashboardLauncher.create({ data: { dashboardId: dashboard.id, parentMenuKey: parent.key, label: 'Synthetic dashboard link', enabled: false } });
          await call('delete', item, { id: parent.id, status: 409 }); await prisma.dashboardLauncher.deleteMany();
          assert.deepEqual(await call('delete', item, { id: parent.id }), { id: parent.id, deleted: true });
          await call('delete', item, { id: parent.id, status: 404 });
          assert.equal(await prisma.launcherMenuSection.count(), 0);
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
