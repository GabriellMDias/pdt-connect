const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { costCentersOpenApi } = require('../scripts/cost-centers-openapi.cjs');
const { CostCentersController } = require('../src/adm/cost-centers/cost-centers.controller');
const { CostCentersService } = require('../src/adm/cost-centers/cost-centers.service');
const { PgService } = require('../src/db/pg/pg.service');
const { SnkApiService } = require('../src/snk-api/snk-api.service');
const { NotificationsService } = require('../src/notifications/notifications.service');

test('cost center CRUD preserves its HTTP, authentication and PostgreSQL behavior', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const externalCalls = [];
      const excluded = name => () => {
        externalCalls.push(name);
        throw new Error('External operation outside this CRUD contract');
      };
      const system = await createAuthenticatedApplication({
        controllers: [CostCentersController],
        providers: [CostCentersService,
          { provide: PgService, useValue: { query: excluded('ERP PostgreSQL') } },
          { provide: SnkApiService, useValue: { executeQueryTyped: excluded('Sankhya') } },
          { provide: NotificationsService, useValue: { create: excluded('notification') } }],
        seed: prisma => seedUsers(prisma, ['operator', 'other']),
      });
      try {
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await costCentersOpenApi());
        const tokens = {};
        for (const role of ['operator', 'other']) {
          const login = await http.post('/api/auth/login').send({
            email: system.users[role].email, password: system.password,
          }).expect(201);
          tokens[role] = login.body.accessToken;
        }
        const call = async (method, suffix = '', body, status = 200, token = tokens.operator) => {
          let operation = http[method]('/api/cost-centers' + suffix);
          if (token) operation = operation.auth(token, { type: 'bearer' });
          if (body !== undefined) operation = operation.send(body);
          const response = await operation.expect(status);
          validate(method, suffix.split('?')[0] ? '/api/cost-centers/{id}' : '/api/cost-centers', response);
          return response.body;
        };
        const center = (id, overrides = {}) => ({ id, description: 'Synthetic center ' + id, activeStatus: true, ...overrides });

        await t.test('all five CRUD operations require the real JWT and recheck user state', async () => {
          for (const [method, path] of [['get', ''], ['post', ''], ['get', '/8100'], ['patch', '/8100'], ['delete', '/8100']]) {
            await call(method, path, method === 'post' ? center(8100) : undefined, 401, null);
          }
          await call('get', '', undefined, 401, 'invalid-token');
          await system.prisma.user.update({ where: { id: system.users.other.id }, data: { activeStatus: false } });
          await call('get', '', undefined, 401, tokens.other);
          await system.prisma.user.update({ where: { id: system.users.other.id }, data: { activeStatus: true } });
          assert.equal(await system.prisma.costCenter.count(), 0);
        });

        await t.test('existing global access works for authenticated operators without named permissions', async () => {
          assert.equal(await system.prisma.userPermission.count(), 0);
          const created = await call('post', '', { ...center(8101), ignored: 'discarded', storeId: 99 }, 201);
          assert.deepEqual(created, center(8101));
          assert.deepEqual(await call('get', '/8101', undefined, 200, tokens.other), created);
          const list = await call('get', '?storeId=999');
          assert.ok(list.some(item => item.id === created.id));
          const updated = await call('patch', '/8101', { description: '  Literal description  ', activeStatus: false }, 200, tokens.other);
          assert.deepEqual(updated, center(8101, { description: '  Literal description  ', activeStatus: false }));
          assert.deepEqual(await call('patch', '/8101', {}), updated);
          assert.deepEqual(await call('delete', '/8101', undefined, 200, tokens.other), updated);
          await call('get', '/8101', undefined, 404);
        });

        await t.test('DTO validation and integer path parsing keep rejected inputs out of PostgreSQL', async () => {
          for (const body of [{}, { ...center(8102), id: '8102' }, { ...center(8102), activeStatus: 'true' },
            { ...center(8102), activeStatus: null }, { ...center(8102), description: 42 }]) {
            await call('post', '', body, 400);
          }
          for (const method of ['get', 'patch', 'delete']) await call(method, '/invalid', undefined, 400);
          assert.equal(await system.prisma.costCenter.count(), 0);
          for (const id of [0, -8102]) {
            const created = await call('post', '', center(id, { description: '' }), 201);
            assert.equal(created.description, '');
          }
          await call('patch', '/0', { activeStatus: 'false' }, 400);
          assert.equal((await call('get', '/0')).activeStatus, true);
        });

        await t.test('nullable historical activeStatus is read and updated without coercion', async () => {
          await system.prisma.costCenter.create({ data: center(8103, { activeStatus: null }) });
          assert.equal((await call('get', '/8103')).activeStatus, null);
          assert.equal((await call('patch', '/8103', { activeStatus: false })).activeStatus, false);
          assert.equal((await call('patch', '/8103', { activeStatus: null })).activeStatus, null);
          assert.ok((await call('get')).some(item => item.id === 8103 && item.activeStatus === null));
        });

        await t.test('the database resolves concurrent duplicate IDs and preserves the winning row', async () => {
          const bodies = [center(8104), center(8104, { description: 'Other synthetic center' })];
          const replies = await Promise.all(bodies.map(body => http.post('/api/cost-centers')
            .auth(tokens.operator, { type: 'bearer' }).send(body)));
          assert.deepEqual(replies.map(reply => reply.status).sort(), [201, 409]);
          replies.forEach(reply => validate('post', '/api/cost-centers', reply));
          const winner = replies.find(reply => reply.status === 201).body;
          assert.deepEqual(await call('get', '/8104'), winner);
          const before = await call('get', '/8103');
          await call('patch', '/8103', { id: 8104 }, 409);
          assert.deepEqual(await call('get', '/8103'), before);
          await call('patch', '/8999', {}, 404);
          await call('delete', '/8999', undefined, 404);
        });

        await t.test('primary key edits cascade to dependents and referenced deletion stays atomic', async () => {
          await call('post', '', center(8105), 201);
          const department = await system.prisma.department.create({ data: {
            costCenterId: 8105, description: 'Synthetic department', departmentVrId1: 1, departmentVrId2: 2, level: 3,
          } });
          assert.equal((await call('patch', '/8105', { id: 8115 })).id, 8115);
          await call('get', '/8105', undefined, 404);
          assert.equal((await system.prisma.department.findUniqueOrThrow({ where: { id: department.id } })).costCenterId, 8115);
          await call('delete', '/8115', undefined, 400);
          assert.equal((await call('get', '/8115')).id, 8115);
          await system.prisma.department.delete({ where: { id: department.id } });
          assert.equal((await call('delete', '/8115')).id, 8115);
        });

        await t.test('inputs accepted by PartialType but rejected by persistence keep the current error response', async () => {
          await call('post', '', center(8106), 201);
          const before = await call('get', '/8106');
          for (const body of [{ id: null }, { description: null }]) {
            await call('patch', '/8106', body, 500);
            assert.deepEqual(await call('get', '/8106'), before);
          }
          assert.equal(await system.prisma.costCenter.count({ where: { id: 8106 } }), 1);
        });

        await t.test('fractional numeric IDs preserve the conversion performed by the current persistence adapter', async () => {
          const created = await call('post', '', center(8107.75), 201);
          assert.equal(created.id, 8107);
          assert.equal((await call('get', '/8107')).description, created.description);
          await call('post', '', center(8107.5), 409);
        });
        assert.deepEqual(externalCalls, []);
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
