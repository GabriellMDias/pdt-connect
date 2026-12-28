const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { waitForBlockedRuntimeTransactions } = require('./support/postgres-locks.cjs');
const { permissionsOpenApi } = require('../scripts/permissions-openapi.cjs');
const { PermissionsController } = require('../src/config/permissions/permissions.controller');
const { PermissionsService } = require('../src/config/permissions/permissions.service');
const { Test } = require('@nestjs/testing');
const { PermissionsModule } = require('../src/config/permissions/permissions.module');
const { BackupCoordinationModule } = require('../src/backup/backup-coordination.module');
const { PrismaService } = require('../src/db/prisma/prisma.service');
const { UsersController } = require('../src/config/users/users.controller');

async function startPermissionModule(prisma) {
  const app = await Test.createTestingModule({ imports: [BackupCoordinationModule, PermissionsModule] })
    .overrideProvider(PrismaService).useValue(prisma).compile();
  try { await app.init(); } finally { await app.close(); }
}

// Pause a write in PostgreSQL until the competing requests also reach a lock.
async function racePermissionWrites(client, triggerEvent, ...requests) {
  await client.query(`
    CREATE FUNCTION hold_permission_write() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      PERFORM pg_advisory_xact_lock(CASE WHEN TG_OP = 'INSERT' THEN 715601 ELSE 715602 END);
      RETURN NEW;
    END; $$;
    CREATE TRIGGER hold_permission_write ${triggerEvent} ON "UserPermission"
    FOR EACH ROW EXECUTE FUNCTION hold_permission_write();
  `);
  const pending = [];
  try {
    await client.query('SELECT pg_advisory_lock(715601), pg_advisory_lock(715602)');
    for (const send of requests) {
      const operation = send();
      pending.push(operation);
      operation.catch(() => {}); // Keep the failure for the caller while the fixture owns the locks.
      await waitForBlockedRuntimeTransactions(client, pending.length);
    }
    if (triggerEvent === 'AFTER INSERT OR DELETE') {
      await client.query('SELECT pg_advisory_unlock(715601)');
      // Wait behind the INSERT transaction. Supertest can keep the first response
      // pending until the shared HTTP server finishes the competing request.
      await client.query('SELECT pg_advisory_xact_lock(715601)');
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock_all()');
    await Promise.allSettled(pending);
    await client.query('DROP TRIGGER hold_permission_write ON "UserPermission"; DROP FUNCTION hold_permission_write()');
  }
  return Promise.all(pending);
}

const raceGrant = (client, grant, competingWrite) =>
  racePermissionWrites(client, 'AFTER INSERT OR DELETE', grant, competingWrite);

test('permissions preserve real access, grouped scopes and transactional updates', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [PermissionsController, UsersController], providers: [PermissionsService],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['reader', 'editor', 'self', 'target', 'inactive', 'removeFirst', 'grantFirst']);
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
        for (const role of ['reader', 'editor', 'self', 'target', 'admin']) {
          const user = users[role];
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
            await call('get', item, { role, userId: -99, status: 404 });
            for (const userId of [0, users.inactive.id]) {
              assert.deepEqual(await call('get', item, { role, userId }), { userId, permissions: [] });
            }
          }
          for (const userId of ['invalid', '1.5']) await call('get', item, { userId, status: 400 });
          await prisma.permission.update({ where: { code: 'permissions:consultar' }, data: { active: false } });
          try { await call('get', item, { role: 'reader', status: 403 }); }
          finally { await prisma.permission.update({ where: { code: 'permissions:consultar' }, data: { active: true } }); }
        });

        await t.test('only authorized callers can distinguish a missing user from a user without grants', async () => {
          const userId = 999999;
          const before = await snapshot();
          await call('get', item, { userId, role: 'self', status: 403 });
          await patch(input(), { userId, role: 'reader', status: 403 });
          const missing = await call('get', item, { userId, status: 404 });
          assert.equal(missing.code, 'permission_user_not_found');
          assert.equal(missing.message, 'Usuário não encontrado.');
          for (const body of [input(), input({ enable: false }), input({ permissionsCode: [] }), input({ storeId: 9101 })]) {
            const error = await patch(body, { userId, status: 404 });
            assert.equal(error.code, missing.code);
            assert.equal(error.message, missing.message);
          }
          assert.deepEqual(await snapshot(), before);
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
          for (const role of ['self', 'reader']) {
            await patch(input(), { role, status: 403 });
            await patch({}, { role, status: 403 });
          }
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
          assert.deepEqual(await snapshot(), beforeEmpty);
        });

        await t.test('a grant with useStorePermission=false keeps its store until explicitly revoked there', async () => {
          const permissionsCode = ['synthetic:beta'];
          const historical = await grant('synthetic:beta', 9102);
          await patch(input({ permissionsCode }));
          const afterGlobal = await patch(input({ permissionsCode, enable: false }));
          assert.deepEqual(afterGlobal.permissions[0].stores, [9102]);
          assert.equal(afterGlobal.permissions[0].global, false);
          assert.deepEqual(await prisma.userPermission.findUnique({ where: { id: historical.id } }), historical);
          const revoked = await patch(input({ permissionsCode, enable: false, storeId: 9102 }));
          assert.deepEqual(revoked.permissions, []);
        });

        await t.test('revocation affects only the selected global or store scope and permits explicit reenable', async () => {
          await grant('synthetic:alpha'); await grant('synthetic:alpha', 9101); await grant('synthetic:alpha', 9102);
          await patch(input({ enable: false, storeId: 9101 }));
          assert.deepEqual((await call('get')).permissions[0].stores, [9102]);
          await patch(input({ enable: false }));
          assert.equal((await call('get')).permissions[0].global, false);
          await patch(input({ enable: true, storeId: null }));
          assert.equal((await call('get')).permissions[0].global, true);
          assert.deepEqual((await call('get')).permissions[0].stores, [9102]);
        });

        await t.test('invalid IDs, missing and inactive codes do not leave changes', async () => {
          const before = await snapshot();
          for (const storeId of [0, -1, 1.5, 'invalid', true, [9101], 2147483648, '1e2', '0x10', '1.00000000000000001']) {
            await patch(input({ storeId, enable: false }), { status: 400 });
          }
          for (const permissionsCode of [['missing:code'], ['synthetic:alpha', 'synthetic:inactive']]) {
            const error = await patch(input({ permissionsCode }), { status: 404 });
            assert.equal(error.code, undefined);
          }
          for (const userId of ['invalid', '1.5', 2147483648, -2147483649, '99999999999999999999999']) {
            await call('get', item, { userId, status: 400 });
            await patch(input(), { userId, status: 400 });
          }
          await patch(input({ storeId: 999999 }), { status: 400 });
          assert.deepEqual(await snapshot(), before);
        });

        await t.test('a missing or non-boolean decision never revokes a global or store grant', async () => {
          await grant('synthetic:alpha'); await grant('synthetic:alpha', 9101);
          const before = await snapshot();
          for (const storeId of [undefined, null, 9101]) {
            for (const enable of [undefined, null, 0, 1, 'false', 'true']) {
              await patch(input({ storeId, enable }), { status: 400 });
            }
          }
          assert.deepEqual(await snapshot(), before);
          await patch(input({ extra: 'discarded', storeId: null, enable: false }));
          const [remaining] = (await call('get')).permissions;
          assert.equal(remaining.global, false);
          assert.deepEqual(remaining.stores, [9101]);
        });

        await t.test('missing, malformed and duplicate codes reject the whole batch before writing', async () => {
          await grant('synthetic:alpha');
          const before = await snapshot();
          await patch({}, { status: 400 });
          for (const permissionsCode of [undefined, null, 'synthetic:alpha',
            ...[1, false, null, {}, [], '', '   ', 'synthetic:alpha'].map(code => ['synthetic:alpha', code])]) {
            await patch(input({ permissionsCode, enable: false }), { status: 400 });
          }
          assert.deepEqual(await snapshot(), before);
        });

        for (const storeId of [null, 9101]) {
          await t.test(`concurrent ${storeId === null ? 'global' : 'store'} grants succeed once per code and scope`, async () => {
            const codes = ['synthetic:alpha', 'synthetic:beta'];
            const results = await raceGrant(fixture.client,
              () => patch(input({ permissionsCode: codes, storeId })),
              () => patch(input({ permissionsCode: [...codes].reverse(), storeId })),
            );
            const view = await call('get');
            for (const result of results) assert.deepEqual(result, view);
            assert.deepEqual(view.permissions.map(p => [p.code, p.global, p.stores]),
              codes.map(code => [code, storeId === null, storeId === null ? [] : [storeId]]));
            const rows = await prisma.userPermission.findMany({ where: { userId: targetId } });
            assert.equal(rows.length, codes.length);
            assert.ok(rows.every(row => row.storeId === storeId));
          });

          await t.test(`a queued ${storeId === null ? 'global' : 'store'} revocation removes the entire preceding batch`, async () => {
            await grant('synthetic:alpha', storeId);
            const otherScope = await grant('synthetic:alpha', storeId === null ? 9101 : null);
            const permissionsCode = ['synthetic:alpha', 'synthetic:beta'];
            const [, revoked] = await raceGrant(fixture.client,
              () => patch(input({ permissionsCode, storeId: storeId === null ? undefined : String(storeId) })),
              () => patch(input({ permissionsCode, enable: false, storeId })),
            );
            assert.deepEqual(await prisma.userPermission.findMany({ where: { userId: targetId } }), [otherScope]);
            assert.deepEqual(revoked, await call('get'));
          });
        }

        const removeUser = async userId => {
          const response = await http.delete('/api/users/' + userId).auth(tokens.admin, { type: 'bearer' }).expect(200);
          assert.equal(response.body.id, userId);
          assert.equal(Object.hasOwn(response.body, 'password'), false);
        };
        const assertRemoved = async userId => {
          assert.equal(await prisma.user.count({ where: { id: userId } }), 0);
          assert.equal(await prisma.userPermission.count({ where: { userId } }), 0);
        };

        await t.test('GET and PATCH queued behind user deletion report a missing target without recreating a grant', async () => {
          const userId = users.removeFirst.id;
          await grant('synthetic:alpha', null, userId);
          // Hold the deleted child row while the parent is still present in other snapshots.
          await racePermissionWrites(fixture.client, 'AFTER DELETE',
            () => removeUser(userId),
            () => call('get', item, { role: 'reader', userId, status: 404 }),
            () => patch(input(), { userId, status: 404 }),
          );
          await assertRemoved(userId);
        });

        await t.test('user deletion waits for the first store grant and removes the committed grant with the user', async () => {
          const userId = users.grantFirst.id;
          // Pause before the FK check can acquire its own lock on the parent.
          const [view] = await racePermissionWrites(fixture.client, 'BEFORE INSERT',
            () => patch(input({ storeId: 9101 }), { userId }),
            () => removeUser(userId),
          );
          assert.deepEqual(view, { userId, permissions: [{
            code: 'synthetic:alpha', global: false, stores: [9101], useStorePermission: true, groupPath: 'geral/synthetic',
          }] });
          await assertRemoved(userId);
        });

        await t.test('an unrelated uniqueness conflict cannot be mistaken for an existing grant', async () => {
          const before = await snapshot();
          await fixture.client.query(`CREATE UNIQUE INDEX pdt_test_scope_limit ON "UserPermission" ("userId") WHERE "userId" = ${targetId}`);
          try {
            await patch(input({ permissionsCode: ['synthetic:alpha', 'synthetic:beta'] }), { status: 409 });
            assert.deepEqual(await snapshot(), before);
          } finally {
            await fixture.client.query('DROP INDEX pdt_test_scope_limit');
          }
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
        await t.test('release startup and seed only add missing codes, with no grants or reactivation', async () => {
          const declared = require('../prisma/seed/jsons/permissions.json');
          const list = () => prisma.permission.findMany({ orderBy: { id: 'asc' } });
          const monthly = await prisma.permission.create({ data: {
            code: 'fluxo-mensal:consultar', label: 'Custom', groupPath: 'legacy/monthly',
            active: false, useStorePermission: false,
          } });
          await prisma.userPermission.create({ data: { userId: targetId, permissionId: monthly.id } });
          await grant('synthetic:alpha', 9101);
          await grant('synthetic:beta');
          const before = await list();
          const grants = await snapshot();
          const missing = declared.filter(p => !before.some(row => row.code === p.code));
          assert.ok(missing.some(p => p.code === 'fluxo-real:consultar'));

          await Promise.all([startPermissionModule(prisma), startPermissionModule(prisma)]);
          const after = await list();
          assert.equal(after.length, before.length + missing.length);
          assert.deepEqual(after.filter(row => before.some(p => p.id === row.id)), before);
          assert.deepEqual(await snapshot(), grants);
          const catalog = await call('get', root);
          for (const entry of missing) {
            const added = catalog.find(row => row.code === entry.code);
            assert.equal(added.label, entry.label);
            assert.equal(added.useStorePermission, entry.useStorePermission ?? false);
            assert.equal(added.sourceType, 'STATIC');
          }
          assert.equal(catalog.find(p => p.code === 'fluxo-real:consultar').groupPath, 'financeiro/fluxo-real');
          assert.ok(!catalog.some(p => p.code === monthly.code));

          // Load the seed client only inside the disposable database environment.
          const seedPermissions = require('../prisma/seed/modules/02-permissions').default;
          try { await seedPermissions(); }
          finally { await require('../prisma/seed/helpers').prisma.$disconnect(); }
          await startPermissionModule(prisma);
          assert.deepEqual(await list(), after);
          assert.deepEqual(await snapshot(), grants);
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
