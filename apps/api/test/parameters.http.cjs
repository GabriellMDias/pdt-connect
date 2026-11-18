const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { parametersOpenApi } = require('../scripts/parameters-openapi.cjs');
const { ParametersController } = require('../src/config/parameters/parameters.controller');
const { ParametersService } = require('../src/config/parameters/parameters.service');

test('parameters preserve authorization, typed fallback, scoped writes and recognized secret masks', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [ParametersController], providers: [ParametersService],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['reader', 'editor', 'full', 'denied', 'inactive']);
          result.users.admin = await prisma.user.create({ data: { id: 0, name: 'Synthetic admin', email: 'admin@example.invalid',
            password: result.users.reader.password, codigoUsuarioVrMaster: 0, activeStatus: true } });
          for (const id of [0, -1, 9101, 9102]) await prisma.store.create({ data: { id, cnpj: 'synthetic-' + id } });
          for (const [role, action] of [['reader', 'consultar'], ['editor', 'editar']]) {
            const permission = await prisma.permission.upsert({ where: { code: 'parameters:' + action }, update: { active: true },
              create: { code: 'parameters:' + action, label: 'Synthetic ' + action } });
            for (const user of [result.users[role], result.users.full]) await prisma.userPermission.create({
              data: { userId: user.id, permissionId: permission.id, storeId: 9102 },
            });
          }
          const group = await prisma.parameterGroup.create({ data: { code: 'SYNTHETIC', name: 'Synthetic group' } });
          const definitions = {};
          for (const [code, type, scope] of [
            ['SYN_TEXT', 'STRING', 'BOTH'], ['SYN_INT', 'INT', 'BOTH'], ['SYN_BOOL', 'BOOL', 'GLOBAL'],
            ['SYN_DECIMAL', 'DECIMAL', 'GLOBAL'], ['SYN_JSON', 'JSON', 'BOTH'], ['SYN_EMPTY', 'STRING', 'STORE'],
            ['SYN_STORE', 'STRING', 'STORE'], ['SYN_GLOBAL', 'STRING', 'GLOBAL'], ['SYN_UNGROUPED', 'STRING', 'BOTH'],
            ['SMTP_PASSWORD', 'STRING', 'BOTH'], ['WEATHER_API_KEY', 'STRING', 'BOTH'],
          ]) {
            const data = { type, scope, description: 'Synthetic ' + code, groupId: code === 'SYN_UNGROUPED' ? null : group.id };
            definitions[code] = await prisma.parameterDefinition.upsert({ where: { code }, update: data, create: { code, ...data } });
          }
          return { ...result, definitions };
        },
      });
      try {
        const { prisma, definitions, users } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await parametersOpenApi());
        const root = '/api/parameters', item = root + '/{code}';
        const codes = Object.keys(definitions);
        const tokens = {};
        for (const [role, user] of Object.entries(users).filter(([role]) => role !== 'inactive')) {
          tokens[role] = (await http.post('/api/auth/login').send({ email: user.email, password: system.password }).expect(201)).body.accessToken;
        }
        const call = async (method, route = item, { code = 'SYN_TEXT', body, query, role = 'full', status = 200 } = {}) => {
          const operation = http[method](route.replace('{code}', encodeURIComponent(code)));
          if (role) operation.auth(tokens[role], { type: 'bearer' });
          if (body !== undefined) operation.send(body);
          if (query) operation.query(query);
          const response = await operation.expect(status); validate(method, route, response); return response.body;
        };
        const patch = (code, value, { body, ...options } = {}) => call('patch', item, { code, body: { value, ...body }, ...options });
        const store = (code, value, storeId = null) => prisma.parameterValue.create({
          data: { definitionId: definitions[code].id, tenantKey: storeId === null ? 'GLOBAL' : 'STORE:' + storeId, storeId, value },
        });
        const values = () => prisma.parameterValue.findMany({ where: { definitionId: { in: Object.values(definitions).map(def => def.id) } }, orderBy: { id: 'asc' } });
        t.beforeEach(async () => {
          await prisma.parameterValue.deleteMany({ where: { definitionId: { in: Object.values(definitions).map(def => def.id) } } });
          for (const [code, value] of [['SYN_TEXT', 'global synthetic'], ['SYN_INT', '7'], ['SYN_BOOL', '1'],
            ['SYN_DECIMAL', '001.2300'], ['SYN_JSON', '{"synthetic":[1,true]}'], ['SYN_GLOBAL', 'global only'], ['SYN_UNGROUPED', 'ungrouped']]) await store(code, value);
          await store('SYN_TEXT', 'store synthetic', 9101); await store('SYN_STORE', 'store only', 9101);
        });

        await t.test('all three routes require valid active identity before validation and persistence', async () => {
          const before = await values();
          for (const [method, route] of [['get', root], ['get', item], ['patch', item]]) {
            await call(method, route, { role: null, status: 401 });
            const response = await http[method](route.replace('{code}', 'SYN_TEXT')).auth('synthetic-invalid-token', { type: 'bearer' }).expect(401);
            validate(method, route, response);
          }
          await prisma.user.update({ where: { id: users.full.id }, data: { activeStatus: false } });
          try { await call('get', root, { status: 401 }); }
          finally { await prisma.user.update({ where: { id: users.full.id }, data: { activeStatus: true } }); }
          assert.deepEqual(await values(), before);
        });

        await t.test('read and edit grants are independent, active and not limited to their administrative store', async () => {
          const before = await values();
          for (const role of ['denied', 'editor']) await call('get', root, { role, status: 403 });
          for (const role of ['denied', 'reader']) await patch('SYN_TEXT', 'refused', { role, status: 403 });
          assert.deepEqual(await values(), before);
          assert.equal((await call('get', item, { role: 'reader', query: { storeId: 9101 } })).source, 'STORE');
          await patch('SYN_TEXT', 'new synthetic', { role: 'editor', body: { value: 'new synthetic', storeId: 9101 } });
          assert.equal((await call('get', item, { query: { storeId: 9101 }, role: 'admin' })).value, 'new synthetic');
          await prisma.permission.update({ where: { code: 'parameters:consultar' }, data: { active: false } });
          try { await call('get', root, { role: 'reader', status: 403 }); }
          finally { await prisma.permission.update({ where: { code: 'parameters:consultar' }, data: { active: true } }); }
        });

        await t.test('list metadata and absent values differ from a missing effective value or definition', async () => {
          const list = (await call('get', root)).filter(row => codes.includes(row.code));
          const empty = list.find(row => row.code === 'SYN_EMPTY');
          assert.deepEqual(empty, { code: 'SYN_EMPTY', description: 'Synthetic SYN_EMPTY', group: 'SYNTHETIC', groupName: 'Synthetic group', scope: 'STORE', type: 'STRING', value: null, source: null });
          const ungrouped = list.find(row => row.code === 'SYN_UNGROUPED');
          assert.equal(ungrouped.group, null); assert.equal(ungrouped.groupName, null);
          assert.equal(list.some(row => 'definitionId' in row || 'tenantKey' in row), false);
          await call('get', item, { code: 'SYN_EMPTY', status: 404 });
          await call('get', item, { code: 'syn_text', status: 404 });
          await patch('MISSING_SYNTHETIC', 'value', { status: 404 });
        });

        await t.test('store overrides and permissive query conversion preserve the current fallback', async () => {
          assert.equal((await call('get', item, { query: { storeId: 9101 } })).value, 'store synthetic');
          for (const storeId of ['', 'invalid', '0', '-1', '1.5', '999999', ['9101', '9102']]) {
            const response = await call('get', item, { query: { storeId } });
            assert.equal(response.source, 'GLOBAL'); assert.equal(response.value, 'global synthetic');
          }
          await store('SYN_STORE', 'legacy global fallback');
          assert.equal((await call('get', item, { code: 'SYN_STORE', query: { storeId: 9102 } })).value, 'legacy global fallback');
          await store('SYN_GLOBAL', 'legacy store override', 9101);
          assert.equal((await call('get', item, { code: 'SYN_GLOBAL', query: { storeId: 9101 } })).source, 'STORE');
          assert.equal((await call('get', root, { query: { storeId: 9101 } })).find(row => row.code === 'SYN_TEXT').value, 'store synthetic');
        });

        await t.test('responses retain INT numbers, BOOL strings, DECIMAL text and every JSON shape', async () => {
          assert.equal((await call('get', item, { code: 'SYN_INT' })).value, 7);
          assert.equal((await call('get', item, { code: 'SYN_BOOL' })).value, 'true');
          assert.equal((await call('get', item, { code: 'SYN_DECIMAL' })).value, '001.2300');
          for (const value of ['null', 'true', 'false', '42', '"text"', '[1,null,{"ok":true}]', '{"list":[false]}']) {
            assert.deepEqual((await patch('SYN_JSON', value)).value, JSON.parse(value));
            assert.deepEqual((await call('get', item, { code: 'SYN_JSON' })).value, JSON.parse(value));
          }
        });

        await t.test('normalization and DTO errors preserve all existing values', async () => {
          const before = await values();
          for (const body of [{}, { value: null }, { value: '' }, { value: true }, { value: 3 }, { value: {} },
            { value: 'text', storeId: '9101' }, { value: 'text', storeId: 1.5 }]) await call('patch', item, { body, status: 400 });
          await patch('SYN_INT', '1.5', { status: 400 });
          await patch('SYN_BOOL', 'yes', { status: 400 });
          await patch('SYN_JSON', '{invalid', { status: 400 });
          assert.deepEqual(await values(), before);
          assert.equal((await patch('SYN_INT', ' 01e2 ')).value, 100);
          assert.equal((await patch('SYN_INT', ' ')).value, 0);
          assert.equal((await patch('SYN_BOOL', ' FALSE ')).value, 'false');
          assert.equal((await patch('SYN_DECIMAL', 'not-a-decimal')).value, 'not-a-decimal');
          assert.equal((await call('patch', item, { body: { value: 'kept', extra: 'discarded' } })).value, 'kept');
        });

        await t.test('write scope rules and per-tenant upsert preserve unrelated overrides', async () => {
          const before = await values();
          await call('patch', item, { code: 'SYN_GLOBAL', body: { value: 'refused', storeId: 9101 }, status: 400 });
          await patch('SYN_STORE', 'refused', { status: 400 });
          assert.deepEqual(await values(), before);
          await patch('SYN_TEXT', 'updated global');
          await patch('SYN_TEXT', 'updated global');
          assert.equal(await prisma.parameterValue.count({ where: { definitionId: definitions.SYN_TEXT.id, tenantKey: 'GLOBAL' } }), 1);
          assert.equal((await call('get', item, { query: { storeId: 9101 } })).value, 'store synthetic');
          await call('patch', item, { body: { value: 'null means global', storeId: null } });
          assert.equal((await call('get')).value, 'null means global');
          for (const storeId of [0, -1]) {
            assert.equal((await call('patch', item, { body: { value: 'integer store', storeId } })).source, 'STORE');
          }
          assert.equal((await call('get', item, { query: { storeId: 0 } })).source, 'GLOBAL');
          assert.equal((await call('get', item, { query: { storeId: -1 } })).source, 'STORE');
        });

        await t.test('recognized secrets are masked in list, read and write while the mask preserves raw persistence', async () => {
          for (const code of ['SMTP_PASSWORD', 'WEATHER_API_KEY']) {
            await patch(code, '********', { status: 400 });
            const original = 'synthetic-only-' + code;
            assert.equal((await patch(code, original)).value, '********');
            const before = await values();
            assert.equal((await patch(code, ' ******** ')).value, '********');
            assert.deepEqual(await values(), before);
            assert.equal((await call('get', item, { code })).value, '********');
            const raw = await system.app.get(ParametersService).getRawEffectiveByCode(code);
            assert.ok(raw.value === original, 'internal raw access must preserve the synthetic value');
          }
          const list = await call('get', root);
          for (const code of ['SMTP_PASSWORD', 'WEATHER_API_KEY']) assert.equal(list.find(row => row.code === code).value, '********');
          await store('SMTP_PASSWORD', '', 9101);
          assert.equal((await call('get', item, { code: 'SMTP_PASSWORD', query: { storeId: 9101 } })).value, '');
          await call('patch', item, { code: 'WEATHER_API_KEY', body: { value: '********', storeId: 9101 }, status: 400 });
          assert.equal((await patch('SYN_TEXT', '********')).value, '********');
        });

        await t.test('an invalid legacy JSON value reports a server failure without rewriting stored configuration', async () => {
          await prisma.parameterValue.update({ where: { definitionId_tenantKey: { definitionId: definitions.SYN_JSON.id, tenantKey: 'GLOBAL' } }, data: { value: '{invalid' } });
          const before = await values();
          await call('get', root, { status: 500 }); await call('get', item, { code: 'SYN_JSON', status: 500 });
          assert.deepEqual(await values(), before);
          await patch('SYN_JSON', '{"recovered":true}');
          assert.deepEqual((await call('get', item, { code: 'SYN_JSON' })).value, { recovered: true });
        });

        await t.test('FK and SQL failures leave the old value intact and a later explicit retry succeeds', async () => {
          const before = await values();
          await call('patch', item, { body: { value: 'refused', storeId: 999999 }, status: 400 });
          assert.deepEqual(await values(), before);
          await fixture.client.query(`
            CREATE FUNCTION pdt_test_parameter_failure() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN RAISE EXCEPTION 'synthetic parameter persistence failure'; END; $$;
            CREATE TRIGGER pdt_test_parameter_failure BEFORE UPDATE ON "ParameterValue"
            FOR EACH ROW EXECUTE FUNCTION pdt_test_parameter_failure();
          `);
          try { await patch('SYN_TEXT', 'retry value', { status: 500 }); assert.deepEqual(await values(), before); }
          finally { await fixture.client.query('DROP TRIGGER pdt_test_parameter_failure ON "ParameterValue"; DROP FUNCTION pdt_test_parameter_failure();'); }
          assert.equal((await patch('SYN_TEXT', 'retry value')).value, 'retry value');
        });

        await t.test('deleting a store clears its FK while the tenant key and effective override remain unchanged', async () => {
          await prisma.store.delete({ where: { id: 9101 } });
          try {
            const persisted = await prisma.parameterValue.findUnique({ where: { definitionId_tenantKey: { definitionId: definitions.SYN_TEXT.id, tenantKey: 'STORE:9101' } } });
            assert.equal(persisted.storeId, null); assert.equal(persisted.tenantKey, 'STORE:9101');
            const effective = await call('get', item, { query: { storeId: 9101 } });
            assert.equal(effective.source, 'STORE'); assert.equal(effective.value, 'store synthetic');
          } finally { await prisma.store.create({ data: { id: 9101, cnpj: 'synthetic-9101' } }); }
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
