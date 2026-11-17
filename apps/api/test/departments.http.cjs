const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { departmentsOpenApi } = require('../scripts/departments-openapi.cjs');
const { DepartmentsController } = require('../src/adm/departments/departments.controller');
const { DepartmentsService } = require('../src/adm/departments/departments.service');

test('departments preserve CRUD, anonymous ERP import and partial failures over real HTTP and PostgreSQL', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('departments');
    await erp.client.query(readFileSync(require.resolve('./support/departments.sql'), 'utf8'));
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database }, async () => {
      const system = await createAuthenticatedApplication({
        controllers: [DepartmentsController], providers: [DepartmentsService],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['operator', 'other']);
          for (const id of [0, 9101, 9102]) await prisma.costCenter.create({ data: {
            id, description: 'Synthetic center ' + id, activeStatus: true,
          } });
          return result;
        },
      });
      try {
        const { prisma } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await departmentsOpenApi());
        const root = '/api/departments';
        const itemRoute = root + '/{id}';
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          const login = await http.post('/api/auth/login').send({ email: user.email, password: system.password }).expect(201);
          tokens[role] = login.body.accessToken;
        }
        const call = async (method, route, { id, body, status = 200, token = tokens.operator } = {}) => {
          const operation = http[method](route.replace('{id}', String(id)));
          if (token) operation.auth(token, { type: 'bearer' });
          if (body !== undefined) operation.send(body);
          const response = await operation.expect(status);
          validate(method, route, response);
          return response.body;
        };
        const input = (overrides = {}) => ({ costCenterId: 9101, description: 'Synthetic manual department',
          departmentVrId1: 1, departmentVrId2: 1, level: 3, ...overrides });
        const create = body => call('post', root, { body, status: 201 });
        const read = id => prisma.department.findUnique({ where: { id } });
        const snapshot = () => prisma.department.findMany({ orderBy: { id: 'asc' } });
        const sequence = async () => (await fixture.client.query('SELECT last_value, is_called FROM department_id_seq')).rows[0];
        const importDepartments = (status = 201) => call('post', root + '/get-departments-vr', { status, token: null });

        await t.test('all CRUD operations require JWT and recheck the active user before validating input', async () => {
          for (const [method, route] of [['get', root], ['post', root], ['get', itemRoute], ['patch', itemRoute], ['delete', itemRoute]]) {
            await call(method, route, { id: 'invalid', token: null, status: 401 });
          }
          await call('get', root, { token: 'invalid-jwt', status: 401 });
          await prisma.user.update({ where: { id: system.users.other.id }, data: { activeStatus: false } });
          try {
            await call('get', root, { token: tokens.other, status: 401 });
          } finally {
            await prisma.user.update({ where: { id: system.users.other.id }, data: { activeStatus: true } });
          }
          assert.equal(await prisma.department.count(), 0);
        });

        await t.test('authenticated users share global CRUD and duplicate hierarchy values remain valid', async () => {
          assert.equal(await prisma.userPermission.count(), 0);
          const payload = input({ description: '  Literal description  ' });
          const created = await create({ ...payload, id: 999999, ignored: true });
          assert.notEqual(created.id, 999999);
          assert.deepEqual(created, { id: created.id, ...payload });
          assert.deepEqual(await call('get', itemRoute, { id: created.id, token: tokens.other }), created);
          const response = await http.get(root).query({ storeId: 999999 }).auth(tokens.other, { type: 'bearer' }).expect(200);
          validate('get', root, response);
          assert.deepEqual(response.body, [created]);
          const changed = await call('patch', itemRoute, { id: created.id, token: tokens.other,
            body: { description: '', costCenterId: 9102, id: 999999 } });
          assert.deepEqual(changed, { ...created, description: '', costCenterId: 9102 });
          assert.deepEqual(await call('patch', itemRoute, { id: created.id, body: {} }), changed);
          const copies = await Promise.all([create(input()), create(input())]);
          assert.notEqual(copies[0].id, copies[1].id);
          for (const row of [changed, ...copies]) {
            assert.deepEqual(await call('delete', itemRoute, { id: row.id, token: tokens.other }), row);
          }
          assert.deepEqual(await call('get', root), []);
        });

        await t.test('DTO types, required fields, positive levels and integer paths reject invalid input', async () => {
          for (const key of Object.keys(input())) {
            const body = input();
            delete body[key];
            await call('post', root, { body, status: 400 });
          }
          for (const change of [{ costCenterId: '9101' }, { description: null }, { description: 42 },
            { departmentVrId1: '1' }, { departmentVrId2: '1' }, { level: 0 }, { level: -1 }, { level: '3' }]) {
            await call('post', root, { body: input(change), status: 400 });
          }
          for (const method of ['get', 'patch', 'delete']) {
            await call(method, itemRoute, { id: 'invalid', body: method === 'patch' ? {} : undefined, status: 400 });
            await call(method, itemRoute, { id: 999999, body: method === 'patch' ? {} : undefined, status: 404 });
          }
          assert.equal(await prisma.department.count(), 0);
        });
        await t.test('FK and null failures preserve the complete existing row', async () => {
          await call('post', root, { body: input({ costCenterId: 999999 }), status: 400 });
          const created = await create(input());
          await call('patch', itemRoute, { id: created.id, body: { description: 'Must roll back', costCenterId: 999999 }, status: 400 });
          assert.deepEqual(await read(created.id), created);
          for (const key of Object.keys(input())) {
            await call('patch', itemRoute, { id: created.id, body: { [key]: null }, status: 500 });
            assert.deepEqual(await read(created.id), created);
          }
        });

        await t.test('numeric input keeps the adapter conversion to integer storage', async () => {
          const created = await create(input({ costCenterId: 9101.75, departmentVrId1: -3.75, departmentVrId2: 0.5, level: 0.5 }));
          assert.deepEqual(created, { id: created.id, ...input(),
            costCenterId: 9101, departmentVrId1: -3, departmentVrId2: 0, level: 0 });
          assert.deepEqual(await call('get', itemRoute, { id: created.id }), created);
        });

        await t.test('anonymous import commits individual upserts, overwrites matching IDs and retries after a batch failure', async () => {
          await prisma.department.create({ data: { id: 8201, ...input({ description: 'Local version before import' }) } });
          const localOnly = await prisma.department.create({ data: { id: 8801, ...input({ description: 'Local-only department' }) } });
          const initialSequence = await sequence();
          await fixture.client.query(`
            CREATE FUNCTION pdt_test_department_batch_failure() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
              IF NEW.id IN (8101, 8102) AND EXISTS (SELECT 1 FROM "Department" WHERE id IN (8101, 8102)) THEN
                RAISE EXCEPTION 'synthetic department batch failure';
              END IF;
              RETURN NEW;
            END;
            $$;
            CREATE TRIGGER pdt_test_department_batch_failure BEFORE INSERT ON "Department"
            FOR EACH ROW EXECUTE FUNCTION pdt_test_department_batch_failure();
          `);
          try {
            assert.equal((await importDepartments(500)).message, 'Failed to update departments');
            assert.equal(await prisma.department.count({ where: { id: { in: [8101, 8102] } } }), 1);
          } finally {
            await fixture.client.query(`
              DROP TRIGGER pdt_test_department_batch_failure ON "Department";
              DROP FUNCTION pdt_test_department_batch_failure();
            `);
          }
          const rows = await importDepartments();
          assert.deepEqual(rows.map(row => row.id).sort(), [8101, 8102, 8201, 8202, 8501, 8502]);
          for (const row of rows) assert.deepEqual(await read(row.id), row);
          assert.equal((await read(8102)).costCenterId, 9101);
          assert.equal((await read(8202)).costCenterId, 9102);
          assert.equal((await read(8502)).costCenterId, 0);
          assert.equal((await read(8201)).description, 'Synthetic parent two');
          assert.equal(await read(8301), null);
          assert.equal(await read(8402), null);
          assert.deepEqual(await read(localOnly.id), localOnly);
          assert.deepEqual(await sequence(), initialSequence);
        });
        await t.test('source edits replace imported fields while removed source rows remain in PDT', async () => {
          await erp.client.query(`
            UPDATE mercadologico SET descricao = 'Renamed synthetic child' WHERE id = 8102;
            UPDATE mercadologico SET id_centrocusto = 9102 WHERE id = 8101;
          `);
          await importDepartments();
          assert.equal((await read(8102)).description, 'Renamed synthetic child');
          assert.equal((await read(8102)).costCenterId, 9102);
          const removed = await read(8102);
          await erp.client.query('DELETE FROM mercadologico WHERE id = 8102');
          const rows = await importDepartments();
          assert.equal(rows.some(row => row.id === 8102), false);
          assert.deepEqual(await read(8102), removed);
        });

        await t.test('an unassigned ERP hierarchy requires the zero cost center in PDT', async () => {
          await prisma.department.deleteMany({ where: { id: { in: [8501, 8502] } } });
          await prisma.costCenter.delete({ where: { id: 0 } });
          try {
            assert.equal((await importDepartments(500)).message, 'Failed to update departments');
            assert.equal(await prisma.department.count({ where: { id: { in: [8501, 8502] } } }), 0);
          } finally {
            await prisma.costCenter.create({ data: { id: 0, description: 'Synthetic unassigned center', activeStatus: true } });
          }
          await importDepartments();
          assert.equal((await read(8501)).costCenterId, 0);
          assert.equal((await read(8502)).costCenterId, 0);
        });

        await t.test('an automatic ID colliding with an imported ID returns conflict without replacing the imported record', async () => {
          const before = await read(8101);
          const state = await sequence();
          try {
            await fixture.client.query("SELECT setval(pg_get_serial_sequence('\"Department\"', 'id'), $1, false)", [8101]);
            await call('post', root, { body: input(), status: 409 });
            assert.deepEqual(await read(8101), before);
          } finally {
            await fixture.client.query("SELECT setval(pg_get_serial_sequence('\"Department\"', 'id'), $1, $2)",
              [state.last_value, state.is_called]);
          }
        });

        await t.test('the ERP adapter stays read-only and a query failure leaves the local rows intact', async () => {
          const { rows: [privileges] } = await erp.client.query(`
            SELECT has_table_privilege('pdt_catalog', 'mercadologico', 'INSERT,UPDATE,DELETE') AS write,
              has_schema_privilege('pdt_catalog', 'public', 'CREATE') AS ddl
          `);
          assert.deepEqual(privileges, { write: false, ddl: false });
          const external = (await erp.client.query('SELECT * FROM mercadologico ORDER BY id')).rows;
          const before = await snapshot();
          await erp.client.query('REVOKE SELECT ON mercadologico FROM pdt_catalog');
          try {
            assert.equal((await importDepartments(500)).message, 'Failed to update departments');
            assert.deepEqual(await snapshot(), before);
          } finally {
            await erp.client.query('GRANT SELECT ON mercadologico TO pdt_catalog');
          }
          await call('post', root + '/get-departments-vr', { status: 201, token: 'invalid-jwt' });
          assert.deepEqual((await erp.client.query('SELECT * FROM mercadologico ORDER BY id')).rows, external);
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
