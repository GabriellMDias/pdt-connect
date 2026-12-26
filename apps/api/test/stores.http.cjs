const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { waitForBlockedRuntimeTransactions } = require('./support/postgres-locks.cjs');
const { parametersOpenApi } = require('../scripts/parameters-openapi.cjs');
const { permissionsOpenApi } = require('../scripts/permissions-openapi.cjs');
const { storesOpenApi } = require('../scripts/stores-openapi.cjs');
const { ParametersController } = require('../src/config/parameters/parameters.controller');
const { ParametersService } = require('../src/config/parameters/parameters.service');
const { PermissionsController } = require('../src/config/permissions/permissions.controller');
const { PermissionsService } = require('../src/config/permissions/permissions.service');
const { StoresController } = require('../src/config/stores/stores.controller');
const { StoresService } = require('../src/config/stores/stores.service');

test('stores preserve CRUD, selector options and ERP import with real authentication and PostgreSQL', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('stores');
    await erp.client.query(readFileSync(require.resolve('./support/stores.sql'), 'utf8'));
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database }, async () => {
      const system = await createAuthenticatedApplication({
        controllers: [StoresController, PermissionsController, ParametersController],
        providers: [StoresService, PermissionsService, ParametersService],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['reader', 'creator', 'editor', 'deleter', 'full', 'scoped', 'global', 'unscoped', 'denied']);
          result.users.admin = await prisma.user.create({ data: { id: 0, name: 'Synthetic admin', email: 'admin@example.invalid',
            password: result.users.reader.password, codigoUsuarioVrMaster: 0, activeStatus: true } });
          for (const id of [-1, 0, 9201, 9202, 9203, 9301]) {
            await prisma.store.create({ data: { id, cnpj: 'synthetic-' + id,
              description: id === 9203 ? null : 'Synthetic description ' + id,
              storeName: id === 9203 ? null : 'Synthetic name ' + id,
              activeStatus: id === 9203 ? null : id !== 9202 } });
          }
          for (const [role, action] of [['reader', 'consultar'], ['creator', 'incluir'], ['editor', 'editar'], ['deleter', 'excluir']]) {
            const permission = await prisma.permission.create({ data: { code: 'stores:' + action, label: action, useStorePermission: true } });
            for (const user of [result.users[role], result.users.full]) {
              await prisma.userPermission.create({ data: { userId: user.id, permissionId: permission.id,
                storeId: role === 'reader' ? 9201 : null } });
            }
          }
          for (const [suffix, scoped, active, role, storeIds] of [
            ['scoped', true, true, 'scoped', [9201, 9202]],
            ['global', true, true, 'global', [null]],
            ['unscoped', false, true, 'unscoped', [9201]],
            ['inactive', true, false, 'scoped', [9203]],
          ]) {
            const permission = await prisma.permission.create({ data: {
              code: 'fixture:' + suffix, label: suffix, useStorePermission: scoped, active,
            } });
            for (const storeId of storeIds) {
              await prisma.userPermission.create({ data: { userId: result.users[role].id, permissionId: permission.id, storeId } });
            }
          }
          return result;
        },
      });
      try {
        const { prisma } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await storesOpenApi());
        const validatePermissions = responseContract(await permissionsOpenApi());
        const validateParameters = responseContract(await parametersOpenApi());
        const root = '/api/stores';
        const itemRoute = root + '/{id}';
        const optionsRoute = root + '/options';
        const importRoute = root + '/get-stores-vr';
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          const response = await http.post('/api/auth/login').send({ email: user.email, password: system.password }).expect(201);
          tokens[role] = response.body.accessToken;
        }
        const call = async (method, route, { id, body, query, role = 'full', status = 200 } = {}) => {
          const operation = http[method](route.replace('{id}', String(id)));
          if (role) operation.auth(tokens[role], { type: 'bearer' });
          if (body !== undefined) operation.send(body);
          if (query) operation.query(query);
          const response = await operation.expect(status);
          validate(method, route, response);
          return response.body;
        };
        const input = (id, overrides = {}) => ({ id, description: 'Synthetic manual description',
          storeName: 'Synthetic manual name', cnpj: 'synthetic-' + id, activeStatus: true, ...overrides });
        const create = body => call('post', root, { body, status: 201 });
        const read = id => prisma.store.findUnique({ where: { id } });
        const snapshot = () => prisma.store.findMany({ orderBy: { id: 'asc' } });
        const options = (role, permissionCode) => call('get', optionsRoute, { role, query: permissionCode === undefined ? {} : { permissionCode } });
        const importStores = (status = 201) => call('post', importRoute, { role: 'editor', status });
        const scopedGrant = async (userId, storeId, enable, status = 200) => {
          const response = await http.patch('/api/permissions/' + userId).auth(tokens.admin, { type: 'bearer' })
            .send({ permissionsCode: ['fixture:scoped'], enable, storeId }).expect(status);
          validatePermissions('patch', '/api/permissions/{userId}', response);
          return response.body;
        };
        const grants = () => prisma.userPermission.findMany({ orderBy: { id: 'asc' } });

        async function parameterFixture(storeId) {
          const store = await create(input(storeId));
          const code = 'SYN_STORE_RACE_' + storeId;
          const { id: definitionId } = await prisma.parameterDefinition.create({
            data: { code, description: 'Synthetic store setting', type: 'STRING', scope: 'BOTH' },
          });
          const fallback = await prisma.parameterValue.create({
            data: { definitionId, tenantKey: 'GLOBAL', value: 'fallback' },
          });
          const values = () => prisma.parameterValue.findMany({ where: { definitionId }, orderBy: { id: 'asc' } });
          const insert = tx => tx.parameterValue.create({
            data: { definitionId, storeId, tenantKey: 'STORE:' + storeId, value: 'local' },
          });
          const effective = async id => {
            const response = await http.get('/api/parameters/' + code).auth(tokens.admin, { type: 'bearer' })
              .query({ storeId: id }).expect(200);
            validateParameters('get', '/api/parameters/{code}', response);
            return [response.body.source, response.body.value];
          };
          return { store, code, fallback, values, insert, effective };
        }

        // Keep the first write uncommitted until PostgreSQL confirms the HTTP writer is waiting.
        async function raceStoreWrite(first, second) {
          let pending, settled;
          try {
            await prisma.$transaction(async tx => {
              await first(tx);
              pending = second();
              settled = Promise.allSettled([pending]);
              await waitForBlockedRuntimeTransactions(fixture.client, 1);
            });
          } finally {
            await settled;
          }
          return pending;
        }

        await t.test('JWT and named permissions protect each administrative operation before validation or writes', async () => {
          const before = await snapshot();
          for (const [method, route] of [['post', root], ['get', root], ['get', itemRoute], ['patch', itemRoute],
            ['delete', itemRoute], ['post', importRoute]]) {
            await call(method, route, { id: 'invalid', role: null, status: 401 });
            await call(method, route, { id: 'invalid', role: 'denied', status: 403 });
          }
          await call('get', optionsRoute, { role: null, status: 401 });
          await prisma.user.update({ where: { id: system.users.full.id }, data: { activeStatus: false } });
          try { await call('get', root, { status: 401 }); }
          finally { await prisma.user.update({ where: { id: system.users.full.id }, data: { activeStatus: true } }); }
          assert.deepEqual(await snapshot(), before);
        });

        await t.test('selector options cover missing codes, absent grants, global grants, scoped grants and administrator bypass', async () => {
          const allIds = [9201, 9202, 9203, 9301];
          const ids = rows => rows.map(row => row.id);
          assert.deepEqual(ids(await options('denied')), allIds);
          assert.deepEqual(ids(await options('denied', '   ')), allIds);
          assert.deepEqual(await options('denied', 'fixture:scoped'), []);
          assert.deepEqual(await options('scoped', 'unknown'), []);
          assert.deepEqual(ids(await options('scoped', ' fixture:scoped ')), [9201, 9202]);
          assert.deepEqual(ids(await options('global', 'fixture:global')), allIds);
          assert.deepEqual(ids(await options('unscoped', 'fixture:unscoped')), allIds);
          assert.deepEqual(ids(await options('admin', 'unknown')), allIds);
          const inactive = (await options('scoped', 'fixture:scoped')).find(row => row.id === 9202);
          assert.equal(inactive.activeStatus, false);
        });

        await t.test('options keep inactive-permission grants while CRUD uses active global permission checks', async () => {
          assert.deepEqual((await options('scoped', 'fixture:inactive')).map(row => row.id), [9203]);
          assert.equal((await call('get', itemRoute, { id: 9301, role: 'reader' })).id, 9301);
          const permission = await prisma.permission.findUniqueOrThrow({ where: { code: 'stores:consultar' } });
          await prisma.permission.update({ where: { id: permission.id }, data: { active: false } });
          try {
            await call('get', root, { role: 'reader', status: 403 });
            assert.deepEqual((await options('reader', 'stores:consultar')).map(row => row.id), [9201]);
          } finally {
            await prisma.permission.update({ where: { id: permission.id }, data: { active: true } });
          }
          const repeated = 'permissionCode=fixture%3Ascoped&permissionCode=fixture%3Aglobal';
          assert.deepEqual(await call('get', optionsRoute, { role: 'scoped', query: repeated }), []);
          const combined = await prisma.permission.create({ data: {
            code: 'fixture:scoped,fixture:global', label: 'Synthetic repeated query', useStorePermission: true,
          } });
          const combinedGrant = await prisma.userPermission.create({ data: {
            userId: system.users.scoped.id, permissionId: combined.id, storeId: 9202,
          } });
          try {
            assert.deepEqual((await call('get', optionsRoute, { role: 'scoped', query: repeated })).map(row => row.id), [9202]);
          } finally {
            await prisma.userPermission.delete({ where: { id: combinedGrant.id } });
            await prisma.permission.delete({ where: { id: combined.id } });
          }
        });
        await t.test('CRUD preserves the positive ordered list, historical nulls and literal input', async () => {
          const list = await call('get', root, { role: 'reader', query: { onlyActive: true, storeId: 9201 } });
          assert.deepEqual(list.map(row => row.id), [9201, 9202, 9203, 9301]);
          assert.equal(list.find(row => row.id === 9202).activeStatus, false);
          assert.deepEqual(list.find(row => row.id === 9203), {
            id: 9203, cnpj: 'synthetic-9203', description: null, storeName: null, activeStatus: null,
          });
          for (const id of [-1, 0]) assert.equal((await call('get', itemRoute, { id, role: 'reader' })).id, id);
          const body = input(9001, { description: '  Literal description  ', storeName: '', cnpj: '' });
          const created = await call('post', root, { body: { ...body, ignored: true }, role: 'creator', status: 201 });
          assert.deepEqual(created, body);
          assert.equal((await call('get', root, { role: 'reader' }))[0].id, 9001);
          const updated = await call('patch', itemRoute, { id: 9001, role: 'editor', body: { storeName: 'Updated synthetic name' } });
          assert.deepEqual(updated, { ...created, storeName: 'Updated synthetic name' });
          assert.deepEqual(await call('patch', itemRoute, { id: 9001, role: 'editor', body: {} }), updated);
          assert.deepEqual(await call('delete', itemRoute, { id: 9001, role: 'deleter' }), updated);
        });

        await t.test('input validation and path parsing preserve the existing error statuses', async () => {
          const before = await snapshot();
          for (const key of Object.keys(input(9002))) {
            const body = input(9002);
            delete body[key];
            await call('post', root, { body, status: 400 });
          }
          for (const change of [{ id: 0 }, { id: -1 }, { id: '9002' }, { storeName: 'x'.repeat(51) },
            { description: null }, { cnpj: 123 }, { activeStatus: 'true' }]) {
            await call('post', root, { body: input(9002, change), status: 400 });
          }
          await call('post', root, { body: input(1e20), status: 500 });
          for (const method of ['get', 'patch', 'delete']) {
            await call(method, itemRoute, { id: 'invalid', body: method === 'patch' ? {} : undefined, status: 400 });
            await call(method, itemRoute, { id: 999999, body: method === 'patch' ? {} : undefined, status: 404 });
          }
          assert.deepEqual(await snapshot(), before);
        });

        await t.test('nullable fields, fractional IDs and renamed-key dependencies keep the persistence contract', async () => {
          const created = await create(input(9002.75, { cnpj: 'synthetic-fractional' }));
          assert.equal(created.id, 9002);
          const permission = await prisma.permission.findUniqueOrThrow({ where: { code: 'fixture:scoped' } });
          const grant = await prisma.userPermission.create({ data: {
            userId: system.users.denied.id, permissionId: permission.id, storeId: 9002,
          } });
          const cache = await prisma.displayProductImageCache.create({ data: {
            storeId: 9002, productId: 1, ean: '0000000000001', imageHash: 'a'.repeat(64),
            storageKey: 'synthetic/not-a-real-file', mimeType: 'image/png', sizeBytes: 1n,
          } });
          const changed = await call('patch', itemRoute, { id: 9002, body: {
            id: 9003.75, storeName: null, description: null, activeStatus: null,
          } });
          assert.deepEqual(changed, { id: 9003, cnpj: created.cnpj, storeName: null, description: null, activeStatus: null });
          assert.equal(await read(9002), null);
          assert.equal((await prisma.userPermission.findUniqueOrThrow({ where: { id: grant.id } })).storeId, 9003);
          assert.equal((await prisma.displayProductImageCache.findUniqueOrThrow({ where: { id: cache.id } })).storeId, 9003);
          for (const body of [{ id: null }, { cnpj: null }]) {
            await call('patch', itemRoute, { id: 9003, body, status: 500 });
            assert.deepEqual(await read(9003), changed);
          }
          await scopedGrant(system.users.denied.id, 9003, false);
          await call('delete', itemRoute, { id: 9003, status: 400 });
          assert.deepEqual(await read(9003), changed);
          await prisma.displayProductImageCache.delete({ where: { id: cache.id } });
          await scopedGrant(system.users.denied.id, 9003, true);
          const before = await grants();
          const blocked = await call('delete', itemRoute, { id: 9003, role: 'deleter', status: 400 });
          assert.match(blocked.message, /permissões.*vínculos/i);
          assert.doesNotMatch(blocked.message, /Prisma|UserPermission|fkey/i);
          assert.deepEqual(await read(9003), changed);
          assert.deepEqual(await grants(), before);
          assert.deepEqual((await options('denied', 'fixture:scoped')).map(row => row.id), [9003]);
          await scopedGrant(system.users.denied.id, 9003, false);
          assert.deepEqual(await call('delete', itemRoute, { id: 9003, role: 'deleter' }), changed);
          assert.deepEqual(await options('denied', 'fixture:scoped'), []);
          assert.deepEqual(await grants(), before.filter(row => row.storeId !== 9003));
        });

        await t.test('inactive and non-scoped permission codes still protect linked stores, even for admin', async () => {
          const extra = await create(input(9008));
          const permission = await prisma.permission.findUniqueOrThrow({ where: { code: 'fixture:unscoped' } });
          const grant = await prisma.userPermission.create({ data: {
            userId: system.users.unscoped.id, permissionId: permission.id, storeId: extra.id,
          } });
          const before = await grants();
          for (const id of [9203, extra.id]) {
            const store = await read(id);
            await call('delete', itemRoute, { id, role: 'admin', status: 400 });
            assert.deepEqual(await read(id), store);
          }
          assert.deepEqual(await grants(), before);
          await prisma.userPermission.delete({ where: { id: grant.id } });
          await call('delete', itemRoute, { id: extra.id });
        });

        await t.test('a concurrent grant blocks DELETE without widening access to other stores', async () => {
          const store = await create(input(9006));
          const userId = system.users.scoped.id;
          const permission = await prisma.permission.findUniqueOrThrow({ where: { code: 'fixture:scoped' } });
          const before = await grants();
          await raceStoreWrite(
            tx => tx.userPermission.create({ data: { userId, permissionId: permission.id, storeId: store.id } }),
            () => call('delete', itemRoute, { id: store.id, role: 'deleter', status: 400 }),
          );
          assert.deepEqual(await read(store.id), store);
          assert.deepEqual((await options('scoped', 'fixture:scoped')).map(row => row.id), [9006, 9201, 9202]);
          await scopedGrant(userId, store.id, false);
          assert.deepEqual(await grants(), before);
          await call('delete', itemRoute, { id: store.id });
        });

        await t.test('a committed deletion rejects a concurrent permission PATCH without leaving a grant', async () => {
          const store = await create(input(9007));
          const before = await grants();
          await raceStoreWrite(
            tx => tx.store.delete({ where: { id: store.id } }),
            () => scopedGrant(system.users.scoped.id, store.id, true, 400),
          );
          assert.equal(await read(store.id), null);
          assert.deepEqual(await grants(), before);
          assert.deepEqual((await options('scoped', 'fixture:scoped')).map(row => row.id), [9201, 9202]);
        });

        await t.test('a concurrent first parameter override blocks DELETE and keeps its original store scope', async () => {
          const { store, insert, values, fallback, effective } = await parameterFixture(9009);
          let original;
          const blocked = await raceStoreWrite(
            async tx => { original = await insert(tx); },
            () => call('delete', itemRoute, { id: store.id, role: 'deleter', status: 400 }),
          );
          assert.match(blocked.message, /parâmetros/i);
          assert.doesNotMatch(blocked.message, /Prisma|ParameterValue|fkey/i);
          assert.deepEqual(await read(store.id), store);
          assert.deepEqual(await values(), [fallback, original]);
          assert.deepEqual(await effective(store.id), ['STORE', 'local']);
        });

        await t.test('a committed deletion rejects a concurrent first parameter PATCH without leaving an override', async () => {
          const { store, code, values, fallback, effective } = await parameterFixture(9010);
          const response = await raceStoreWrite(
            tx => tx.store.delete({ where: { id: store.id } }),
            async () => http.patch('/api/parameters/' + code).auth(tokens.admin, { type: 'bearer' })
              .send({ storeId: store.id, value: 'local' }).expect(400),
          );
          validateParameters('patch', '/api/parameters/{code}', response);
          assert.equal(await read(store.id), null);
          assert.deepEqual(await values(), [fallback]);
          assert.deepEqual(await effective(store.id), ['GLOBAL', 'fallback']);
        });

        await t.test('renumbering after a concurrent first override moves both the store FK and parameter key', async () => {
          const { store, insert, values, fallback, effective } = await parameterFixture(9011);
          const newId = 9012;
          let original;
          const changed = await raceStoreWrite(
            async tx => { original = await insert(tx); },
            () => call('patch', itemRoute, { id: store.id, role: 'editor', body: { id: newId } }),
          );
          assert.deepEqual(changed, { ...store, id: newId });
          assert.equal(await read(store.id), null);
          assert.deepEqual(await values(), [fallback, { ...original, storeId: newId, tenantKey: 'STORE:' + newId }]);
          assert.deepEqual(await effective(store.id), ['GLOBAL', 'fallback']);
          assert.deepEqual(await effective(newId), ['STORE', 'local']);
        });

        await t.test('concurrent duplicate IDs and duplicate CNPJs are rejected by PostgreSQL without partial rows', async () => {
          const responses = await Promise.all(['first', 'second'].map(name => http.post(root)
            .auth(tokens.creator, { type: 'bearer' }).send(input(9004, { cnpj: 'synthetic-' + name }))));
          assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
          for (const response of responses) validate('post', root, response);
          const winner = responses.find(response => response.status === 201).body;
          assert.deepEqual(await read(9004), winner);
          await call('post', root, { body: input(9005, { cnpj: winner.cnpj }), status: 409 });
          assert.equal(await read(9005), null);
          await call('delete', itemRoute, { id: 9004 });
        });
        await t.test('ERP import commits rows individually and retries while preserving existing local settings', async () => {
          const existing = await read(9301);
          await fixture.client.query(`
            CREATE FUNCTION pdt_test_store_import_failure() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
              IF NEW.id IN (9401, 9402) AND EXISTS (SELECT 1 FROM "Store" WHERE id IN (9401, 9402)) THEN
                RAISE EXCEPTION 'synthetic store import failure';
              END IF;
              RETURN NEW;
            END;
            $$;
            CREATE TRIGGER pdt_test_store_import_failure BEFORE INSERT ON "Store"
            FOR EACH ROW EXECUTE FUNCTION pdt_test_store_import_failure();
          `);
          try {
            assert.equal((await importStores(500)).message, 'Failed to update stores');
            assert.equal(await prisma.store.count({ where: { id: { in: [9401, 9402] } } }), 1);
          } finally {
            await fixture.client.query(`
              DROP TRIGGER pdt_test_store_import_failure ON "Store";
              DROP FUNCTION pdt_test_store_import_failure();
            `);
          }
          const rows = await importStores();
          assert.deepEqual(rows.map(row => row.id).sort(), [9301, 9401, 9402]);
          assert.deepEqual(await read(9301), { ...existing, description: 'Updated ERP description' });
          assert.equal(rows.find(row => row.id === 9401).cnpj, 11111111119401);
          assert.deepEqual(await read(9401), { id: 9401, cnpj: '11111111119401',
            description: 'Synthetic imported store', storeName: 'Synthetic imported store', activeStatus: false });
          assert.deepEqual(await read(9402), { id: 9402, cnpj: '11111111119402',
            description: null, storeName: null, activeStatus: false });
          assert.equal(await read(9501), null);
          const beforeRetry = await snapshot();
          await importStores();
          assert.deepEqual(await snapshot(), beforeRetry);
          await erp.client.query(`
            UPDATE fornecedor SET cnpj = 22222222229401 WHERE id = 2;
            UPDATE loja SET descricao = 'Renamed source store' WHERE id = 9401;
            DELETE FROM loja WHERE id = 9402;
          `);
          await importStores();
          assert.deepEqual(await read(9401), { id: 9401, cnpj: '11111111119401',
            description: 'Renamed source store', storeName: 'Synthetic imported store', activeStatus: false });
          assert.ok(await read(9402));
        });

        await t.test('duplicate and absent ERP CNPJs keep the import error and allow recovery after correcting the source', async () => {
          await erp.client.query(`
            INSERT INTO fornecedor VALUES (4, 11111111119401);
            INSERT INTO loja VALUES (9601, 'Synthetic conflicting CNPJ', 4);
          `);
          assert.equal((await importStores(500)).message, 'Failed to update stores');
          assert.equal(await read(9601), null);
          await erp.client.query('UPDATE fornecedor SET cnpj = 11111111119601 WHERE id = 4');
          await importStores();
          assert.equal((await read(9601)).cnpj, '11111111119601');
          await erp.client.query(`
            INSERT INTO fornecedor VALUES (5, NULL);
            INSERT INTO loja VALUES (9701, 'Synthetic missing CNPJ', 5);
          `);
          try {
            assert.equal((await importStores(500)).message, 'Failed to update stores');
            assert.equal(await read(9701), null);
          } finally {
            await erp.client.query('DELETE FROM loja WHERE id = 9701; DELETE FROM fornecedor WHERE id = 5');
          }
        });

        await t.test('a text CNPJ from the ERP preserves leading zeros in the response and local creation', async () => {
          await erp.client.query(`
            ALTER TABLE fornecedor ALTER COLUMN cnpj TYPE text USING cnpj::text;
            INSERT INTO fornecedor VALUES (5, '00000000009701');
            INSERT INTO loja VALUES (9701, 'Synthetic text CNPJ', 5);
          `);
          const rows = await importStores();
          assert.equal(rows.find(row => row.id === 9701).cnpj, '00000000009701');
          assert.equal((await read(9701)).cnpj, '00000000009701');
        });

        await t.test('the ERP role stays read-only and loss of SELECT leaves PDT unchanged', async () => {
          const external = (await erp.client.query(`
            SELECT (SELECT jsonb_agg(l ORDER BY id) FROM loja l) AS stores,
              (SELECT jsonb_agg(f ORDER BY id) FROM fornecedor f) AS suppliers
          `)).rows[0];
          const { rows: [privileges] } = await erp.client.query(`
            SELECT has_table_privilege('pdt_catalog', 'loja', 'INSERT,UPDATE,DELETE') AS write,
              has_schema_privilege('pdt_catalog', 'public', 'CREATE') AS ddl
          `);
          assert.deepEqual(privileges, { write: false, ddl: false });
          const before = await snapshot();
          await erp.client.query('REVOKE SELECT ON loja FROM pdt_catalog');
          try {
            assert.equal((await importStores(500)).message, 'Failed to update stores');
            assert.deepEqual(await snapshot(), before);
          } finally {
            await erp.client.query('GRANT SELECT ON loja TO pdt_catalog');
          }
          await importStores();
          assert.deepEqual((await erp.client.query(`
            SELECT (SELECT jsonb_agg(l ORDER BY id) FROM loja l) AS stores,
              (SELECT jsonb_agg(f ORDER BY id) FROM fornecedor f) AS suppliers
          `)).rows[0], external);
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
