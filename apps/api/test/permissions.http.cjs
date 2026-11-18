const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { permissionsOpenApi } = require('../scripts/permissions-openapi.cjs');
const { PermissionsController } = require('../src/config/permissions/permissions.controller');
const { PermissionsService } = require('../src/config/permissions/permissions.service');

test('permissions preserve real access, grouped scopes and transactional updates', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [PermissionsController], providers: [PermissionsService],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['reader', 'editor', 'self', 'target', 'inactive']);
          result.users.admin = await prisma.user.create({ data: { id: 0, name: 'Synthetic admin', email: 'admin@example.invalid',
            password: result.users.reader.password, codigoUsuarioVrMaster: 0, activeStatus: true } });
          for (const id of [9101, 9102]) await prisma.store.create({ data: { id, cnpj: 'synthetic-' + id } });
          const permissions = {};
          for (const [code, data] of [
            ['synthetic:beta', { groupPath: '  synthetic/custom  ', sourceType: 'REPORT', sourceId: '11111111-1111-4111-8111-111111111111' }],
            ['permissions:consultar', {}], ['permissions:editar', {}],
            ['synthetic:alpha', { useStorePermission: true }],
            ['synthetic:inactive', { active: false }],
          ]) permissions[code] = await prisma.permission.create({ data: { code, label: code, ...data } });
          for (const [role, code] of [['reader', 'permissions:consultar'], ['editor', 'permissions:editar']]) {
            await prisma.userPermission.create({ data: { userId: result.users[role].id, permissionId: permissions[code].id, storeId: 9102 } });
          }
          return { ...result, permissions };
        },
      });
      try {
        const { prisma, users, permissions } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await permissionsOpenApi());
        const root = '/api/permissions', item = root + '/{userId}';
        const targetId = users.target.id;
        const tokens = {};
        for (const [role, user] of Object.entries(users).filter(([role]) => role !== 'inactive')) {
          const response = await http.post('/api/auth/login').send({ email: user.email, password: system.password }).expect(201);
          tokens[role] = response.body.accessToken;
        }
        const call = async (method, route = item, { userId = targetId, body, role = 'editor', status = 200 } = {}) => {
          const operation = http[method](route.replace('{userId}', String(userId)));
          if (role) operation.auth(tokens[role], { type: 'bearer' });
          if (body !== undefined) operation.send(body);
          const response = await operation.expect(status); validate(method, route, response); return response.body;
        };
        const snapshot = () => prisma.userPermission.findMany({ orderBy: { id: 'asc' } });
        const grant = (code, storeId = null, userId = targetId) => prisma.userPermission.create({
          data: { userId, permissionId: permissions[code].id, storeId },
        });
        const patch = (body, options) => call('patch', item, { body, ...options });
        const input = (overrides = {}) => ({ permissionsCode: ['synthetic:alpha'], enable: true, ...overrides });
        t.beforeEach(async () => { await prisma.userPermission.deleteMany({ where: { userId: targetId } }); });

        await t.test('all routes reject missing, invalid and inactive identities before validation', async () => {
          const before = await snapshot();
          for (const [method, route] of [['get', root], ['get', item], ['patch', item]]) {
            await call(method, route, { userId: 'invalid', role: null, status: 401 });
            const response = await http[method](route.replace('{userId}', 'invalid')).auth('invalid-fixture-token', { type: 'bearer' }).expect(401);
            validate(method, route, response);
          }
          await prisma.user.update({ where: { id: users.self.id }, data: { activeStatus: false } });
          try { await call('get', item, { userId: users.self.id, role: 'self', status: 401 }); }
          finally { await prisma.user.update({ where: { id: users.self.id }, data: { activeStatus: true } }); }
          await http.post('/api/auth/login').send({ email: users.inactive.email, password: system.password }).expect(401);
          assert.deepEqual(await snapshot(), before);
        });

        await t.test('catalog access uses either active administrative grant and resolves group metadata', async () => {
          await call('get', root, { role: 'self', status: 403 });
          const catalog = await call('get', root, { role: 'reader' });
          const codes = catalog.map(row => row.code);
          assert.deepEqual(codes.filter(code => Object.hasOwn(permissions, code)), ['permissions:consultar', 'permissions:editar', 'synthetic:alpha', 'synthetic:beta']);
          assert.equal(codes.includes('synthetic:inactive'), false);
          assert.ok(catalog.every(row => row.active));
          assert.equal(catalog.find(row => row.code === 'permissions:consultar').groupPath, 'configuracoes/permissoes');
          assert.equal(catalog.find(row => row.code === 'synthetic:alpha').groupPath, 'geral/synthetic');
          const beta = catalog.find(row => row.code === 'synthetic:beta');
          assert.equal(beta.groupPath, 'synthetic/custom'); assert.equal(beta.sourceType, 'REPORT');
          assert.equal(beta.sourceId, permissions['synthetic:beta'].sourceId);
          assert.deepEqual(await call('get', root), catalog);
          assert.deepEqual(await call('get', root, { role: 'admin' }), catalog);
          await prisma.permission.update({ where: { code: 'permissions:consultar' }, data: { active: false } });
          try { await call('get', root, { role: 'reader', status: 403 }); }
          finally { await prisma.permission.update({ where: { code: 'permissions:consultar' }, data: { active: true } }); }
        });

        await t.test('self read works without grants while another user requires active read or edit access', async () => {
          assert.deepEqual(await call('get', item, { userId: users.self.id, role: 'self' }), { userId: users.self.id, permissions: [] });
          await call('get', item, { role: 'self', status: 403 });
          for (const role of ['reader', 'editor', 'admin']) {
            assert.deepEqual(await call('get', item, { role }), { userId: targetId, permissions: [] });
            assert.deepEqual(await call('get', item, { role, userId: -99 }), { userId: -99, permissions: [] });
          }
          for (const userId of ['invalid', '1.5']) await call('get', item, { userId, status: 400 });
          await prisma.permission.update({ where: { code: 'permissions:consultar' }, data: { active: false } });
          try { await call('get', item, { role: 'reader', status: 403 }); }
          finally { await prisma.permission.update({ where: { code: 'permissions:consultar' }, data: { active: true } }); }
        });

        await t.test('the grouped view preserves global plus store scopes and hides inactive or absent codes', async () => {
          await grant('synthetic:alpha'); await grant('synthetic:alpha', 9101); await grant('synthetic:alpha', 9102);
          await grant('synthetic:beta', 9101); await grant('synthetic:inactive');
          const view = await call('get');
          assert.deepEqual(view.permissions.map(row => row.code), ['synthetic:alpha', 'synthetic:beta']);
          assert.deepEqual({ ...view.permissions[0], stores: view.permissions[0].stores.sort() }, {
            code: 'synthetic:alpha', global: true, stores: [9101, 9102], useStorePermission: true, groupPath: 'geral/synthetic',
          });
          assert.deepEqual(view.permissions[1], { code: 'synthetic:beta', global: false, stores: [9101], useStorePermission: false, groupPath: 'synthetic/custom' });
          assert.equal(await prisma.userPermission.count({ where: { userId: targetId } }), 5);
        });

        await t.test('read access cannot write and inactive edit grants are rejected without effects', async () => {
          const before = await snapshot();
          for (const role of ['self', 'reader']) await patch(input(), { role, status: 403 });
          await prisma.permission.update({ where: { code: 'permissions:editar' }, data: { active: false } });
          try { await patch(input(), { status: 403 }); }
          finally { await prisma.permission.update({ where: { code: 'permissions:editar' }, data: { active: true } }); }
          assert.deepEqual(await snapshot(), before);
        });

        await t.test('enable and replay keep one row per scope without limiting administration to the grant store', async () => {
          await patch(input()); const global = await snapshot();
          await patch(input()); assert.deepEqual(await snapshot(), global);
          await patch(input({ storeId: '9101' })); const scoped = await snapshot();
          await patch(input({ storeId: 9101 })); assert.deepEqual(await snapshot(), scoped);
          const view = await patch(input({ permissionsCode: ['synthetic:beta'], storeId: 9101 }));
          assert.equal(view.permissions.find(row => row.code === 'synthetic:beta').useStorePermission, false);
          assert.deepEqual(view.permissions.find(row => row.code === 'synthetic:alpha').stores, [9101]);
          const beforeEmpty = await snapshot(); await patch(input({ permissionsCode: [] }));
          assert.deepEqual(await patch(input({ permissionsCode: [] }), { userId: 999999 }), { userId: 999999, permissions: [] });
          assert.deepEqual(await snapshot(), beforeEmpty);
        });

        await t.test('revocation affects only the selected global or store scope and permits explicit reenable', async () => {
          await grant('synthetic:alpha'); await grant('synthetic:alpha', 9101); await grant('synthetic:alpha', 9102);
          await patch(input({ enable: false, storeId: 9101 }));
          assert.deepEqual((await call('get')).permissions[0].stores, [9102]);
          assert.deepEqual(await patch(input({ enable: false }), { userId: 999999 }), { userId: 999999, permissions: [] });
          await patch(input({ enable: false }));
          assert.equal((await call('get')).permissions[0].global, false);
          await patch(input({ enable: true, storeId: null }));
          assert.equal((await call('get')).permissions[0].global, true);
          assert.deepEqual((await call('get')).permissions[0].stores, [9102]);
        });

        await t.test('invalid values, unknown codes and duplicates do not leave changes', async () => {
          const before = await snapshot();
          for (const body of [input({ permissionsCode: 'synthetic:alpha' }), input({ enable: 'false' }),
            ...[0, -1, 1.5, 'invalid'].map(storeId => input({ storeId }))]) await patch(body, { status: 400 });
          for (const permissionsCode of [['missing:code'], ['synthetic:alpha', 'synthetic:inactive'], ['synthetic:alpha', 'synthetic:alpha']]) {
            await patch(input({ permissionsCode }), { status: 404 });
          }
          for (const userId of ['invalid', '1.5']) await patch(input(), { userId, status: 400 });
          await patch(input({ storeId: 999999 }), { status: 400 });
          await patch(input(), { userId: 999999, status: 400 });
          assert.deepEqual(await snapshot(), before);
        });

        await t.test('the partial DTO keeps missing and null field behavior rather than silently requiring a full PATCH', async () => {
          const before = await snapshot();
          for (const body of [{}, { enable: true }, input({ permissionsCode: null }), input({ permissionsCode: [1] })]) await patch(body, { status: 500 });
          assert.deepEqual(await snapshot(), before);
          await grant('synthetic:alpha'); await grant('synthetic:alpha', 9101);
          await patch({ permissionsCode: ['synthetic:alpha'] });
          assert.equal((await call('get')).permissions[0].global, false);
          await patch(input()); await patch(input({ enable: null }));
          assert.equal((await call('get')).permissions[0].global, false);
          await patch(input({ extra: 'discarded', storeId: null }));
          assert.equal((await call('get')).permissions[0].global, true);
          assert.deepEqual((await call('get')).permissions[0].stores, [9101]);
        });

        await t.test('a failure after the first insert rolls back the entire batch and permits a later retry', async () => {
          const before = await snapshot();
          await fixture.client.query(`
            CREATE FUNCTION pdt_test_permission_failure() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
              IF NEW."userId" = ${targetId} AND EXISTS (SELECT 1 FROM "UserPermission" WHERE "userId" = NEW."userId") THEN
                RAISE EXCEPTION 'synthetic permission batch failure';
              END IF;
              RETURN NEW;
            END; $$;
            CREATE TRIGGER pdt_test_permission_failure BEFORE INSERT ON "UserPermission"
            FOR EACH ROW EXECUTE FUNCTION pdt_test_permission_failure();
          `);
          const body = input({ permissionsCode: ['synthetic:alpha', 'synthetic:beta'], storeId: 9101 });
          try { await patch(body, { status: 500 }); assert.deepEqual(await snapshot(), before); }
          finally { await fixture.client.query('DROP TRIGGER pdt_test_permission_failure ON "UserPermission"; DROP FUNCTION pdt_test_permission_failure();'); }
          const view = await patch(body);
          assert.deepEqual(view.permissions.map(row => row.code), ['synthetic:alpha', 'synthetic:beta']);
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
