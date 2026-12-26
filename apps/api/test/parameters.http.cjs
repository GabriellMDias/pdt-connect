const assert = require('node:assert/strict');
const { test } = require('node:test');
const { isDeepStrictEqual } = require('node:util');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { parametersOpenApi } = require('../scripts/parameters-openapi.cjs');
const { storesOpenApi } = require('../scripts/stores-openapi.cjs');
const { ParametersController } = require('../src/config/parameters/parameters.controller');
const { ParametersService } = require('../src/config/parameters/parameters.service');
const { StoresController } = require('../src/config/stores/stores.controller');
const { StoresService } = require('../src/config/stores/stores.service');

const secretCodes = [
  'SMTP_PASSWORD', 'WEATHER_API_KEY', 'sankhya.password', 'sankhya.client_secret',
  'sankhya.x-token', 'backup.gdrive.client_secret', 'backup.gdrive.refresh_token',
];
const visibleCodes = ['sankhya.client_id', 'backup.gdrive.client_id', 'sankhya.username', 'sankhya.password_label'];
const secretMarker = 'PDT_PRIVATE_FIXTURE_';

test('parameters preserve authorization, typed fallback, scoped writes and recognized secret masks', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [ParametersController, StoresController], providers: [ParametersService, StoresService],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['reader', 'editor', 'full', 'denied', 'inactive']);
          result.users.admin = await prisma.user.create({ data: { id: 0, name: 'Synthetic admin', email: 'admin@example.invalid',
            password: result.users.reader.password, codigoUsuarioVrMaster: 0, activeStatus: true } });
          for (const id of [0, -1, 1, 9101, 9102, 2147483647]) await prisma.store.create({ data: { id, cnpj: 'synthetic-' + id } });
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
            ['dre.prov_perda_secos', 'DECIMAL', 'GLOBAL'],
            ['SYN_JSON_NULL', 'JSON', 'GLOBAL'], ['vr.prest_serv', 'JSON', 'GLOBAL'],
            ['SYN_STORE', 'STRING', 'STORE'], ['SYN_GLOBAL', 'STRING', 'GLOBAL'], ['SYN_UNGROUPED', 'STRING', 'BOTH'],
            ...[...secretCodes, ...visibleCodes].map(code => [code, 'STRING', 'BOTH']),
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
        const validateStore = responseContract(await storesOpenApi());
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
          const response = await operation.expect(status);
          assert.ok(!response.text.includes(secretMarker), 'An administrative response exposed a synthetic secret');
          validate(method, route, response);
          return response.body;
        };
        const patch = (code, value, { body, ...options } = {}) => call('patch', item, { code, body: { value, ...body }, ...options });
        const store = (code, value, storeId = null) => prisma.parameterValue.create({
          data: { definitionId: definitions[code].id, tenantKey: storeId === null ? 'GLOBAL' : 'STORE:' + storeId, storeId, value },
        });
        const values = () => prisma.parameterValue.findMany({ where: { definitionId: { in: Object.values(definitions).map(def => def.id) } }, orderBy: { id: 'asc' } });
        const changeStore = async (method, id, status, body) => {
          const operation = http[method]('/api/stores/' + id).auth(tokens.admin, { type: 'bearer' });
          if (body) operation.send(body);
          const response = await operation.expect(status);
          validateStore(method, '/api/stores/{id}', response);
          return response.body;
        };
        const createStore = id => prisma.store.create({ data: { id, cnpj: 'synthetic-' + id } });
        const legacy = (code, tenantKey, storeId, value = 'unbound synthetic') =>
          prisma.parameterValue.create({ data: { definitionId: definitions[code].id, tenantKey, storeId, value } });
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
            for (const [role, status] of [[null, 401], ['denied', 403]]) {
              await call(method, route, { role, status, query: { storeId: '0' },
                body: method === 'patch' ? { value: 'refused', storeId: -1 } : undefined });
            }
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
          for (const query of [undefined, { storeId: 9102 }]) {
            const absent = await call('get', item, { code: 'SYN_EMPTY', query, status: 404 });
            assert.equal(absent.code, 'parameter_value_not_set');
            const unknown = await call('get', item, { code: 'syn_text', query, status: 404 });
            assert.equal(Object.hasOwn(unknown, 'code'), false);
          }
          await patch('MISSING_SYNTHETIC', 'value', { status: 404 });
        });

        await t.test('both GETs accept one decimal store ID and retain fallback for a positive ID without an override', async () => {
          for (const storeId of [1, 2147483647]) {
            const written = await patch('SYN_TEXT', 'store ' + storeId, { body: { storeId } });
            assert.equal(written.source, 'STORE');
          }
          for (const [query, source, value] of [
            [undefined, 'GLOBAL', 'global synthetic'],
            [{ storeId: '1' }, 'STORE', 'store 1'],
            [{ storeId: '2147483647' }, 'STORE', 'store 2147483647'],
            [{ storeId: '9101' }, 'STORE', 'store synthetic'],
            [{ storeId: '0009101', extra: 'discarded' }, 'STORE', 'store synthetic'],
            [{ storeId: '9102' }, 'GLOBAL', 'global synthetic'],
            [{ storeId: '999999' }, 'GLOBAL', 'global synthetic'],
          ]) {
            const detail = await call('get', item, { query });
            const listed = (await call('get', root, { query })).find(row => row.code === 'SYN_TEXT');
            for (const row of [detail, listed]) assert.deepEqual([row.source, row.value], [source, value]);
          }
        });

        await t.test('invalid or ambiguous store queries never select a legacy override or silently use the global value', async () => {
          for (const id of [0, -1]) await store('SYN_TEXT', 'legacy ' + id, id);
          const before = await values();
          const invalid = ['', ' ', ' 9101', '9101 ', '+9101', '0', '000', '-1', '1.5', '9101.0',
            '9101.00000000000000001', '0x238d', '9101e0', '2147483648', 'invalid', 'NaN', 'null', 'Infinity'];
          for (const query of [...invalid.map(storeId => ({ storeId })),
            'storeId=9101&storeId=9101', 'storeId=9101&storeId=9102', 'storeId[]=9101',
            'storeId[0]=9101', 'storeId=9101&storeId[]=9102', 'store_id=9101', 'storeID=9101', 'storeId%20=9101']) {
            for (const route of [root, item]) await call('get', route, { query, status: 400 });
          }
          assert.deepEqual(await values(), before);
        });

        await t.test('coherent legacy overrides and global fallbacks remain readable across definition scopes', async () => {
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
          const decimal = '00090071992547409931234567890.0000000000000000000000000012300';
          assert.equal((await patch('SYN_DECIMAL', decimal)).value, decimal);
          assert.equal((await call('get', item, { code: 'SYN_DECIMAL' })).value, decimal);
          for (const value of ['null', 'true', 'false', '42', '"text"', '[1,null,{"ok":true}]', '{"list":[false]}']) {
            assert.deepEqual((await patch('SYN_JSON', value)).value, JSON.parse(value));
            assert.deepEqual((await call('get', item, { code: 'SYN_JSON' })).value, JSON.parse(value));
          }
        });

        await t.test('dre.prov_perda_secos validates the percentage without rewriting decimal text or other DECIMAL codes', async () => {
          const code = 'dre.prov_perda_secos';
          const where = { definitionId_tenantKey: { definitionId: definitions[code].id, tenantKey: 'GLOBAL' } };
          for (const text of ['002,500', '2.5']) {
            const saved = await patch(code, text);
            assert.equal(saved.source, 'GLOBAL');
            assert.equal(saved.value, text);
            assert.equal((await prisma.parameterValue.findUniqueOrThrow({ where })).value, text);
            assert.equal((await call('get', item, { code })).value, text);
          }

          const before = await prisma.parameterValue.findUniqueOrThrow({ where });
          const trailingJunk = '2.5_SYNTHETIC_PRIVATE_INPUT';
          for (const text of [
            trailingJunk, '2,5.0', '2.5,0', '', '   ', '9'.repeat(310),
            '0.' + '0'.repeat(400) + '1', // underflows while parsing
            '0.' + '0'.repeat(323) + '5', // finite percentage, but dividing by 100 yields zero
          ]) {
            const error = await patch(code, text, { status: 400 });
            if (text) assert.ok(!JSON.stringify(error).includes(text), 'A rejected percentage must not be echoed');
            assert.deepEqual(await prisma.parameterValue.findUniqueOrThrow({ where }), before);
          }
          assert.equal((await patch('SYN_DECIMAL', trailingJunk)).value, trailingJunk);
        });

        await t.test('INT preserves exact safe boundaries and normalizes integral legacy spellings', async () => {
          const code = 'SYN_INT';
          const where = { definitionId_tenantKey: { definitionId: definitions[code].id, tenantKey: 'GLOBAL' } };
          const stored = await store(code, ' 0x2A ', 9101);
          assert.equal((await call('get', item, { code, query: { storeId: 9101 } })).value, 42);
          assert.equal((await system.app.get(ParametersService).getRawEffectiveByCode(code, 9101)).value, 42);
          assert.deepEqual(await prisma.parameterValue.findUnique({ where: { id: stored.id } }), stored);
          for (const [text, expected] of [
            ['9007199254740991', Number.MAX_SAFE_INTEGER], ['-9007199254740991', Number.MIN_SAFE_INTEGER],
            ['+00042', 42], ['-000', 0], ['  ', 0], [' 01e2 ', 100], ['-42.000', -42],
            ['1.23e2', 123], ['90071992547409910e-1', Number.MAX_SAFE_INTEGER], ['0x2A', 42],
          ]) {
            assert.equal((await patch(code, text)).value, expected);
            assert.equal((await prisma.parameterValue.findUniqueOrThrow({ where })).value, String(expected));
            assert.equal((await call('get', item, { code })).value, expected);
          }
        });

        await t.test('INT refuses unsafe, rounded and underflowing inputs without touching global or store values', async () => {
          await store('SYN_INT', '19', 9101);
          const before = await values();
          for (const text of [
            '9007199254740992', '-9007199254740992', '9007199254740993', '0x20000000000000',
            '1.00000000000000001', '9007199254740991.25', '90071992547409909e-1', '1e-400', '-1e-999',
          ]) {
            const error = await patch('SYN_INT', text, { status: 400 });
            assert.ok(!JSON.stringify(error).includes(text), 'A rejected integer must not be echoed');
          }
          await patch('SYN_INT', '-9007199254740993', { body: { storeId: 9101 }, status: 400 });
          assert.ok(isDeepStrictEqual(await values(), before), 'Invalid integers must preserve the existing rows');
        });

        await t.test('vr.prest_serv rejects incomplete JSON without echoing input or replacing the existing list', async () => {
          const code = 'vr.prest_serv';
          await store(code, JSON.stringify({ cpfs: ['7'] }));
          const before = await values();
          const marker = 'SYNTHETIC_PRIVATE_INPUT';
          for (const payload of [
            null, {}, [], { cpfs: null }, { cpfs: marker }, { cpfs: 12 }, { cpfs: { marker } },
            ...[null, true, { marker }, [12], '', '  ', '---', marker].map(item => ({ cpfs: ['3', item] })),
          ]) {
            const value = JSON.stringify(payload);
            const error = await patch(code, value, { status: 400 });
            const response = JSON.stringify(error);
            assert.ok(!response.includes(marker) && !response.includes(JSON.stringify(value).slice(1, -1)),
              'Validation errors must not echo the supplied list');
            assert.ok(isDeepStrictEqual(await values(), before), 'Rejected input must preserve every stored row');
          }
        });

        await t.test('vr.prest_serv accepts short text, punctuation, numbers and an explicit empty list', async () => {
          const code = 'vr.prest_serv';
          for (const cpfs of [['7', '0.1-2', 34], []]) {
            const saved = await patch(code, JSON.stringify({ cpfs }));
            const read = await call('get', item, { code });
            for (const row of [saved, read]) {
              assert.equal(row.source, 'GLOBAL');
              assert.ok(isDeepStrictEqual(row.value, { cpfs }), 'The explicit list must round-trip unchanged');
            }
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
          assert.equal((await patch('SYN_BOOL', ' FALSE ')).value, 'false');
          assert.equal((await patch('SYN_DECIMAL', 'not-a-decimal')).value, 'not-a-decimal');
          assert.equal((await call('patch', item, { body: { value: 'kept', extra: 'discarded' } })).value, 'kept');
        });

        await t.test('write scope rules and per-tenant upsert preserve unrelated overrides', async () => {
          const before = await values();
          await call('patch', item, { code: 'SYN_GLOBAL', body: { value: 'refused', storeId: 9101 }, status: 400 });
          await patch('SYN_STORE', 'refused', { status: 400 });
          assert.deepEqual(await values(), before);
          assert.equal((await patch('SYN_TEXT', 'updated global')).source, 'GLOBAL');
          await patch('SYN_TEXT', 'updated global');
          assert.equal(await prisma.parameterValue.count({ where: { definitionId: definitions.SYN_TEXT.id, tenantKey: 'GLOBAL' } }), 1);
          assert.equal((await call('get', item, { query: { storeId: 9101 } })).value, 'store synthetic');
          assert.equal((await patch('SYN_TEXT', 'null means global', { body: { storeId: null } })).source, 'GLOBAL');
          assert.equal((await call('get')).value, 'null means global');
        });

        await t.test('PATCH rejects invalid store IDs before any update, including masked legacy values', async () => {
          for (const storeId of [0, -1]) {
            await store('SYN_TEXT', 'legacy ' + storeId, storeId);
            await store('SMTP_PASSWORD', 'synthetic legacy', storeId);
          }
          const before = await values();
          for (const storeId of [0, -1, 1.5, 2147483648, '9101', '', true, [9101], {}]) {
            await patch('SYN_TEXT', 'refused', { body: { storeId }, status: 400 });
          }
          for (const body of [{ store_id: 9101 }, { storeID: 9101 }, { 'storeId[]': 9101 },
            { storeId: null, 'storeId[0]': 9101 }]) {
            await patch('SYN_TEXT', 'refused', { body, status: 400 });
          }
          for (const storeId of [0, -1]) {
            await patch('SMTP_PASSWORD', '********', { body: { storeId }, status: 400 });
          }
          assert.deepEqual(await values(), before);
        });

        await t.test('PATCH never accepts store selection in the query, even when the body agrees', async () => {
          await store('SMTP_PASSWORD', 'synthetic global');
          const before = await values();
          for (const query of ['storeId=9101', 'storeId=', 'storeId=9101&storeId=9102', 'storeId[]=9101', 'storeId[0]=9101', 'storeId%20=9101']) {
            await patch('SYN_TEXT', 'refused', { query, status: 400 });
          }
          for (const storeId of [null, 9101, 9102]) {
            await patch('SYN_TEXT', 'refused', { query: { storeId: 9101 }, body: { storeId }, status: 400 });
          }
          await patch('SMTP_PASSWORD', '********', { query: { storeId: 9101 }, status: 400 });
          assert.deepEqual(await values(), before);
          const accepted = await patch('SYN_TEXT', 'local', { query: { extra: 'discarded' }, body: { storeId: 9101 } });
          assert.deepEqual([accepted.source, accepted.value], ['STORE', 'local']);
        });

        const assertMasked = (row, source) => {
          assert.ok(row.value === '********', 'The administrative value must be masked');
          assert.equal(row.source, source);
        };
        const assertRaw = async (code, storeId, source, expected) => {
          const raw = await system.app.get(ParametersService).getRawEffectiveByCode(code, storeId);
          assert.equal(raw.source, source);
          assert.ok(raw.value === expected, 'The internal consumer must receive the original value for this scope');
        };

        await t.test('a mask cannot create a secret or turn a global fallback into a store override', async () => {
          const query = { storeId: 9101 };
          const absent = await call('get', root, { query });
          for (const code of secretCodes) {
            const row = absent.find(entry => entry.code === code);
            assert.deepEqual([row.source, row.value], [null, null]);
            await call('get', item, { code, query, status: 404 });
            await patch(code, '********', { status: 400 });
            const original = secretMarker + code + '_global';
            assertMasked(await patch(code, original), 'GLOBAL');
            const before = await values();
            await patch(code, ' ******** ', { body: query, status: 400 });
            assert.ok(isDeepStrictEqual(await values(), before), 'The inherited secret must remain global');
            assertMasked(await call('get', item, { code, query }), 'GLOBAL');
            await assertRaw(code, query.storeId, 'GLOBAL', original);
          }
          const inherited = await call('get', root, { query });
          for (const code of secretCodes) assertMasked(inherited.find(row => row.code === code), 'GLOBAL');
          await store('SMTP_PASSWORD', '', 9101);
          assert.equal((await call('get', item, { code: 'SMTP_PASSWORD', query: { storeId: 9101 } })).value, '');
        });

        await t.test('secret rotation keeps the same row and only replaces the explicitly selected scope', async () => {
          for (const code of secretCodes) {
            await store(code, secretMarker + code + '_old_global');
            await store(code, secretMarker + code + '_old_store', 9101);
          }
          for (const [storeId, source] of [[null, 'GLOBAL'], [9101, 'STORE']]) {
            const query = storeId === null ? undefined : { storeId };
            for (const code of secretCodes) {
              const before = await values();
              const original = before.find(row => row.definitionId === definitions[code].id && row.storeId === storeId);
              assertMasked(await patch(code, ' ******** ', { body: { storeId } }), source);
              assert.ok(isDeepStrictEqual(await values(), before), 'Submitting the mask must preserve every row');
              await assertRaw(code, storeId ?? undefined, source, original.value);
              const rotated = secretMarker + code + '_new_' + source;
              assertMasked(await patch(code, rotated, { body: { storeId } }), source);
              const expected = before.map(row => row.id === original.id ? { ...row, value: rotated } : row);
              assert.ok(isDeepStrictEqual(await values(), expected), 'Rotation must update exactly the original row');
              assertMasked(await call('get', item, { code, query }), source);
              await assertRaw(code, storeId ?? undefined, source, rotated);
            }
            const list = await call('get', root, { query });
            for (const code of secretCodes) assertMasked(list.find(row => row.code === code), source);
          }
        });

        await t.test('similar public configuration codes stay visible and accept the literal mask as text', async () => {
          for (const code of visibleCodes) {
            const value = 'visible-' + code;
            assert.equal((await patch(code, value)).value, value);
            assert.equal((await call('get', item, { code })).value, value);
          }
          const list = await call('get', root);
          for (const code of visibleCodes) assert.equal(list.find(row => row.code === code).value, 'visible-' + code);
          await patch('sankhya.client_id', '********');
          assert.equal((await call('get', item, { code: 'sankhya.client_id' })).value, '********');
          assert.equal((await patch('SYN_TEXT', '********')).value, '********');
        });

        const malformedJson = 'PDT_BAD{synthetic';
        const assertSanitized = (payload, raw = malformedJson) => {
          const text = JSON.stringify(payload);
          assert.ok(!text.includes(raw) && !/PDT_BAD|SyntaxError|Unexpected token|JSON\.parse/.test(text),
            'Parameter diagnostics must not expose the stored input or parser details');
        };
        const assertSafeRejection = async (operation, raw) => {
          await assert.rejects(operation, error => {
            assert.ok(error instanceof Error);
            assertSanitized([error, error.message, error.stack, error.cause?.message, error.cause?.stack], raw);
            return true;
          });
        };

        const legacyCases = [
          { type: 'JSON', reason: 'parameter_invalid_json', global: { synthetic: [1, true] }, local: { local: true },
            invalid: { GLOBAL: malformedJson, STORE: malformedJson }, recovery: { recovered: true } },
          { type: 'INT', reason: 'parameter_invalid_integer', global: 7, local: 19,
            invalid: { GLOBAL: '9007199254740993', STORE: '19.000000000000000001' }, recovery: -42 },
        ];
        for (const { type, reason, global, local, invalid: badValues, recovery } of legacyCases) {
          for (const source of ['GLOBAL', 'STORE']) await t.test(`invalid ${source} ${type} affects only its effective row and requires explicit repair`, async () => {
            const code = 'SYN_' + type;
            const raw = badValues[source];
            const service = system.app.get(ParametersService);
            const storeId = source === 'STORE' ? 9101 : null;
            const query = { storeId: storeId ?? 9102 };
            const healthyQuery = source === 'STORE' ? undefined : { storeId: 9101 };
            const healthyValue = source === 'STORE' ? global : local;
            await store('SYN_JSON_NULL', 'null');
            await store(code, JSON.stringify(local), 9101);
            const broken = await prisma.parameterValue.update({
              where: { definitionId_tenantKey: { definitionId: definitions[code].id, tenantKey: storeId ? 'STORE:9101' : 'GLOBAL' } },
              data: { value: raw },
            });
            const before = await values();
            const list = await call('get', root, { query });
            assertSanitized(list, raw);
            const invalid = list.find(row => row.code === code);
            assert.deepEqual([invalid.value, invalid.source, invalid.valueError], [null, source, reason]);
            assert.deepEqual(list.filter(row => Object.hasOwn(row, 'valueError')).map(row => row.code), [code]);
            const actualNull = list.find(row => row.code === 'SYN_JSON_NULL');
            const absent = list.find(row => row.code === 'SYN_EMPTY');
            assert.deepEqual([actualNull.value, actualNull.source], [null, 'GLOBAL']);
            assert.deepEqual([absent.value, absent.source], [null, null]);
            if (type === 'JSON') assert.equal(list.find(row => row.code === 'SYN_INT').value, 7);
            else assert.deepEqual(list.find(row => row.code === 'SYN_JSON').value, { synthetic: [1, true] });

            const conflict = await call('get', item, { code, query, status: 409 });
            assertSanitized(conflict, raw);
            assert.deepEqual([conflict.statusCode, conflict.code, conflict.source], [409, reason, source]);
            assert.ok(typeof conflict.message === 'string' && conflict.message.trim());
            assert.equal(Object.hasOwn(conflict, 'value'), false);
            await assertSafeRejection(service.getEffectiveByCode(code, query.storeId), raw);
            await assertSafeRejection(service.getRawEffectiveByCode(code, query.storeId), raw);
            const healthy = (await call('get', root, { query: healthyQuery })).find(row => row.code === code);
            assert.deepEqual(healthy.value, healthyValue);
            assert.equal(Object.hasOwn(healthy, 'valueError'), false);
            assert.deepEqual((await call('get', item, { code, query: healthyQuery })).value, healthyValue);
            assert.deepEqual(await values(), before);

            assertSanitized(await patch(code, raw, { body: { storeId }, status: 400 }), raw);
            assert.deepEqual(await values(), before);
            const corrected = JSON.stringify(recovery);
            const saved = await patch(code, corrected, { body: { storeId } });
            assert.deepEqual([saved.value, saved.source], [recovery, source]);
            assert.deepEqual(await values(), before.map(row => row.id === broken.id ? { ...row, value: corrected } : row));
            const repaired = (await call('get', root, { query })).find(row => row.code === code);
            assert.deepEqual(repaired.value, recovery);
            assert.equal(Object.hasOwn(repaired, 'valueError'), false);
            assert.deepEqual((await call('get', item, { code, query })).value, recovery);
          });
        }

        await t.test('recognized secrets are masked before administrative JSON parsing, while raw reads reject malformed data', async () => {
          const where = { code: { in: secretCodes } };
          const service = system.app.get(ParametersService);
          await prisma.parameterDefinition.updateMany({ where, data: { type: 'JSON' } });
          try {
            for (const code of secretCodes) await store(code, malformedJson);
            const before = await values();
            const list = await call('get', root);
            assertSanitized(list);
            for (const code of secretCodes) {
              const listed = list.find(row => row.code === code);
              assert.equal(Object.hasOwn(listed, 'valueError'), false);
              for (const row of [listed, await call('get', item, { code }), await patch(code, '********')]) {
                assertSanitized(row);
                assert.deepEqual([row.value, row.source], ['********', 'GLOBAL']);
              }
              await assertSafeRejection(service.getRawEffectiveByCode(code));
            }
            assert.deepEqual(await values(), before);
          } finally {
            await prisma.parameterDefinition.updateMany({ where, data: { type: 'STRING' } });
          }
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

        await t.test('renumbering a store moves its overrides atomically and frees the previous ID', async () => {
          await createStore(9111);
          await store('SYN_TEXT', 'linked text', 9111);
          await store('SYN_STORE', 'linked store only', 9111);
          const before = await values();
          await changeStore('patch', 9111, 200, { id: 9112, description: 'Renumbered' });
          assert.deepEqual(await values(), before.map(row => row.storeId === 9111
            ? { ...row, storeId: 9112, tenantKey: 'STORE:9112' } : row));
          await prisma.store.create({ data: { id: 9111, cnpj: 'synthetic-other-store' } });
          assert.equal((await call('get', item, { query: { storeId: 9111 } })).source, 'GLOBAL');
          await call('get', item, { code: 'SYN_STORE', query: { storeId: 9111 }, status: 404 });
          assert.equal((await call('get', item, { query: { storeId: 9112 } })).value, 'linked text');
          await patch('SYN_TEXT', 'edited', { body: { storeId: 9112 } });
          assert.equal((await values()).filter(row => row.storeId === 9112).length, 2);
          await changeStore('delete', 9111, 200);
        });

        await t.test('a colliding legacy key rolls back the store update and all its overrides', async () => {
          const original = await createStore(9121);
          await store('SYN_TEXT', 'keep', 9121);
          await store('SYN_STORE', 'second', 9121);
          await legacy('SYN_STORE', 'STORE:9122', null);
          const before = await values();
          await changeStore('patch', 9121, 409, { id: 9122, description: 'Must roll back' });
          assert.deepEqual(await prisma.store.findUnique({ where: { id: 9121 } }), original);
          assert.equal(await prisma.store.findUnique({ where: { id: 9122 } }), null);
          assert.deepEqual(await values(), before);
        });

        await t.test('orphan and mismatched keys stay invisible after store ID reuse, including raw and masked reads', async () => {
          await legacy('SYN_TEXT', 'STORE:9131', null);
          await legacy('SYN_STORE', 'STORE:9131', 9102);
          await legacy('SYN_EMPTY', 'GLOBAL', 9102);
          await legacy('WEATHER_API_KEY', 'STORE:9131', null);
          const before = await values();
          const query = { storeId: 9131 };
          const service = system.app.get(ParametersService);
          assert.equal((await call('get', item, { query })).source, 'GLOBAL');
          await createStore(9131);
          const list = await call('get', root, { query });
          assert.equal(list.find(row => row.code === 'SYN_TEXT').value, 'global synthetic');
          assert.equal((await service.getRawEffectiveByCode('SYN_TEXT', 9131)).value, 'global synthetic');
          for (const code of ['SYN_STORE', 'SYN_EMPTY', 'WEATHER_API_KEY']) {
            assert.equal(list.find(row => row.code === code).source, null);
            await call('get', item, { query, code, status: 404 });
            await assert.rejects(service.getRawEffectiveByCode(code, 9131), { status: 404 });
          }
          assert.deepEqual(await values(), before);
        });

        await t.test('PATCH refuses to overwrite or adopt mismatched values, including a secret mask', async () => {
          await legacy('SYN_TEXT', 'STORE:9102', null);
          await legacy('SYN_EMPTY', 'STORE:9102', 9101);
          await legacy('SYN_INT', 'STORE:999999', null);
          await legacy('WEATHER_API_KEY', 'GLOBAL', 9102);
          const before = await values();
          for (const [code, value, storeId] of [
            ['SYN_TEXT', 'new', 9102], ['SYN_EMPTY', 'updated', 9102], ['SYN_INT', '3', 999999],
            ['WEATHER_API_KEY', '********', null], ['WEATHER_API_KEY', 'replacement', null],
          ]) {
            const error = await patch(code, value, { body: { storeId }, status: 409 });
            assert.match(error.message, /vínculo/i);
            assert.doesNotMatch(error.message, /synthetic|Prisma|replacement/);
          }
          assert.deepEqual(await values(), before);
        });

        await t.test('renumbering cannot reactivate a mismatched historical store key', async () => {
          const original = await createStore(9141);
          await legacy('SYN_TEXT', 'STORE:9142', original.id);
          const before = await values();
          const error = await changeStore('patch', 9141, 400, { id: 9142 });
          assert.match(error.message, /parâmetros/i);
          assert.doesNotMatch(error.message, /Prisma|ParameterValue|synthetic/i);
          assert.deepEqual(await prisma.store.findUnique({ where: { id: 9141 } }), original);
          assert.equal(await prisma.store.findUnique({ where: { id: 9142 } }), null);
          assert.deepEqual(await values(), before);
        });

        await t.test('store deletion with linked parameters leaves the store and values unchanged', async () => {
          const before = await values();
          const error = await changeStore('delete', 9101, 400);
          assert.match(error.message, /parâmetros/i);
          assert.deepEqual(await values(), before);
          assert.equal((await call('get', item, { query: { storeId: 9101 } })).value, 'store synthetic');
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
