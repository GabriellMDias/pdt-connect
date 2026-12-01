const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { costCentersOpenApi } = require('../scripts/cost-centers-openapi.cjs');
const { CostCentersController } = require('../src/adm/cost-centers/cost-centers.controller');
const { CostCentersService } = require('../src/adm/cost-centers/cost-centers.service');
const { SnkApiService } = require('../src/snk-api/snk-api.service');
const { NotificationsService } = require('../src/notifications/notifications.service');
const { ParametersService } = require('../src/config/parameters/parameters.service');
const { EmailService } = require('../src/email/email.service');

test('allocation types preserve HTTP permissions and actual writes across disposable PDT and ERP databases', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('allocation');
    await erp.client.query(readFileSync(require.resolve('./support/cost-center-allocation.sql'), 'utf8'));
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database, PG_DATABASE_USER: 'pdt_runtime' }, async () => {
      const excludedCalls = [];
      const excluded = name => () => { excludedCalls.push(name); throw new Error('External operation outside the allocation contract'); };
      const roles = ['reader', 'creator', 'editor', 'deleter', 'full', 'denied', 'inactive'];
      const system = await createAuthenticatedApplication({
        controllers: [CostCentersController],
        providers: [CostCentersService, NotificationsService,
          { provide: SnkApiService, useValue: { executeQueryTyped: excluded('Sankhya') } },
          { provide: ParametersService, useValue: { getRawEffectiveByCode: async () => ({ value: false }) } },
          { provide: EmailService, useValue: { sendMail: excluded('email') } }],
        seed: async prisma => {
          const seeded = await seedUsers(prisma, roles);
          for (const [role, action] of Object.entries({ reader: 'consultar', creator: 'incluir', editor: 'editar', deleter: 'excluir' })) {
            const permission = await prisma.permission.create({ data: { code: 'cost-center-types:' + action, label: action } });
            for (const userId of [seeded.users[role].id, seeded.users.full.id]) {
              await prisma.userPermission.create({ data: { userId, permissionId: permission.id } });
            }
          }
          await prisma.user.updateMany({ where: { id: { in: [seeded.users.full.id, seeded.users.inactive.id] } }, data: { notifyCostCenterType: true } });
          for (const id of [9201, 9202]) await prisma.store.create({ data: { id, cnpj: 'synthetic-' + id, storeName: 'Synthetic store ' + id } });
          for (const id of [9101, 9102, 9103]) await prisma.costCenter.create({ data: { id, description: 'Synthetic center ' + id, activeStatus: true } });
          return seeded;
        },
      });
      try {
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await costCentersOpenApi());
        const tokens = {};
        for (const role of roles.filter(role => role !== 'inactive')) {
          const login = await http.post('/api/auth/login').send({ email: system.users[role].email, password: system.password }).expect(201);
          tokens[role] = login.body.accessToken;
        }
        const paths = Object.fromEntries(Object.entries({ create: 'create-cost-center-type', update: 'update-cost-center-type/{id}',
          remove: 'delete-cost-center-type/{id}', list: 'find-all-cost-center-types', one: 'find-one-cost-center-type/{id}' })
          .map(([key, suffix]) => [key, '/api/cost-centers/' + suffix]));
        const call = async (method, route, { id, body, status = 200, role = 'full', empty = false } = {}) => {
          let operation = http[method](route.replace('{id}', String(id)));
          if (role) operation = operation.auth(tokens[role], { type: 'bearer' });
          if (body !== undefined) operation = operation.send(body);
          const response = await operation.expect(status);
          if (empty) { assert.equal(response.text, ''); assert.equal(response.headers['content-type'], undefined); }
          else validate(method, route, response);
          return response.body;
        };
        const item = (costCenterId = 9101, storeId = 9201, percentage = 100) => ({ costCenterId, storeId, percentage });
        const allocation = (description, costCenterTypeItems = [item()], overrides = {}) => ({ description,
          verified: false, useParticipationStore: false, useParticipationCostCenter: false, costCenterTypeItems, ...overrides });
        const create = body => call('post', paths.create, { body, status: 201 });
        const erpItems = async id => (await erp.client.query('SELECT centrocusto3, id_loja, percentual FROM centrocustoitem WHERE id_centrocusto = $1 ORDER BY id', [id])).rows;
        const erpHeader = async id => (await erp.client.query('SELECT * FROM tipocentrocusto WHERE id = $1', [id])).rows[0];
        let percentageType;

        await t.test('all five operations require JWT and their own named permission before writing', async () => {
          for (const [method, route, wrongRole] of [['post', paths.create, 'reader'], ['patch', paths.update, 'creator'],
            ['delete', paths.remove, 'reader'], ['get', paths.list, 'creator'], ['get', paths.one, 'editor']]) {
            for (const [role, status] of [[null, 401], ['denied', 403], [wrongRole, 403]]) {
              await call(method, route, { id: 9999, body: method === 'post' ? allocation('Denied') : undefined, role, status });
            }
          }
          assert.equal(await system.prisma.costCenterType.count(), 0);
          assert.equal((await erp.client.query('SELECT count(*)::int AS count FROM tipocentrocusto')).rows[0].count, 3);
          assert.equal((await erp.client.query("SELECT has_schema_privilege('pdt_runtime', 'public', 'CREATE') AS allowed")).rows[0].allowed, false);
        });

        await t.test('percentage creation converts numeric input and writes both stores plus real notification recipients', async () => {
          percentageType = await call('post', paths.create, { role: 'creator', status: 201, body: allocation('Percentage', [
            { costCenterId: '9101', storeId: '9201', percentage: '60' }, item(9102, 9202, 40),
          ]) });
          assert.equal(percentageType.activeStatus, true);
          assert.equal(percentageType.costCenterTypeItems, undefined);
          assert.deepEqual(await call('get', paths.one, { id: percentageType.id, role: 'reader' }), percentageType);
          const listing = await call('get', paths.list, { role: 'reader' });
          assert.equal(listing[0].costCenterTypeItems.length, 2);
          assert.ok(listing[0].costCenterTypeItems.every(row => row.costCenterTypeId === percentageType.id && Number.isInteger(row.id)));
          const header = await erpHeader(percentageType.id_costcentertype_vr);
          assert.equal(header.utilizapercentual, true);
          assert.equal(header.id_situacaocadastro, 1);
          assert.deepEqual(await erpItems(header.id), [
            { centrocusto3: 1, id_loja: 9201, percentual: 60 }, { centrocusto3: 2, id_loja: 9202, percentual: 40 },
          ]);
          const notification = await system.prisma.notification.findFirstOrThrow({ where: { type: 'cost-center-type.created' }, include: { recipients: true } });
          assert.deepEqual(notification.data, { costCenterTypeId: percentageType.id });
          assert.deepEqual(notification.recipients.map(row => row.userId), [system.users.full.id]);
        });

        await t.test('participation mode keeps nullable percentages, zero in ERP and existing Boolean conversion', async () => {
          const created = await create(allocation('Participation', [
            { costCenterId: 9101, storeId: 9201, participation: false },
            { costCenterId: 9102, storeId: 9202, percentage: null, participation: 'false' },
          ], { activeStatus: false }));
          const stored = await system.prisma.costCenterTypeItem.findMany({ where: { costCenterTypeId: created.id }, orderBy: { id: 'asc' } });
          assert.deepEqual(stored.map(row => [row.percentage, row.participation]), [[null, false], [null, true]]);
          const header = await erpHeader(created.id_costcentertype_vr);
          assert.equal(header.utilizapercentual, false);
          assert.equal(header.id_situacaocadastro, 0);
          assert.deepEqual((await erpItems(header.id)).map(row => row.percentual), [0, 0]);
          const rounded = await create(allocation('Rounded total', [item(9101, 9201, 33.333), item(9102, 9202, 66.667)]));
          assert.equal((await erpItems(rounded.id_costcentertype_vr)).length, 2);
        });

        await t.test('invalid allocations fail before ERP mutation and malformed IDs keep their HTTP status', async () => {
          const count = await system.prisma.costCenterType.count();
          const erpCount = (await erp.client.query('SELECT count(*)::int AS count FROM tipocentrocusto')).rows[0].count;
          for (const items of [[], [item(0)], [item(9101, 0)], [item(9101, 9201, -1)], [item(9101, 9201, 99)],
            [item(9101, 9201, 50), { costCenterId: 9102, storeId: 9202, participation: true }],
            [{ costCenterId: 9101, storeId: 9201, participation: null }]]) {
            await call('post', paths.create, { body: allocation('Invalid', items), status: 400 });
          }
          for (const [method, route] of [['get', paths.one], ['patch', paths.update], ['delete', paths.remove]]) {
            await call(method, route, { id: 'invalid', body: method === 'patch' ? {} : undefined, status: 400 });
          }
          await call('patch', paths.update, { id: 999999, body: {}, status: 404 });
          await call('delete', paths.remove, { id: 999999, status: 404 });
          assert.equal(await system.prisma.costCenterType.count(), count);
          assert.equal((await erp.client.query('SELECT count(*)::int AS count FROM tipocentrocusto')).rows[0].count, erpCount);
        });

        await t.test('PATCH replaces items atomically in PDT before ERP and rolls back local FK failures', async () => {
          const id = percentageType.id;
          const before = await system.prisma.costCenterType.findUniqueOrThrow({ where: { id }, include: { costCenterTypeItems: true } });
          await call('patch', paths.update, { id, role: 'editor', body: { description: 'Must roll back', costCenterTypeItems: [item(9101, 99999)] }, status: 400 });
          assert.deepEqual(await system.prisma.costCenterType.findUniqueOrThrow({ where: { id }, include: { costCenterTypeItems: true } }), before);
          assert.equal((await erpHeader(percentageType.id_costcentertype_vr)).descricao, 'Percentage');
          const changed = await call('patch', paths.update, { id, role: 'editor', body: { description: 'Replaced', activeStatus: null, costCenterTypeItems: [item(9102, 9201)] } });
          assert.equal(changed.activeStatus, null);
          assert.equal(changed.costCenterTypeItems, undefined);
          const stored = await system.prisma.costCenterTypeItem.findMany({ where: { costCenterTypeId: id } });
          assert.equal(stored.length, 1);
          assert.ok(!before.costCenterTypeItems.some(row => row.id === stored[0].id));
          assert.deepEqual(await erpItems(changed.id_costcentertype_vr), [{ centrocusto3: 2, id_loja: 9201, percentual: 100 }]);
          assert.equal((await erpHeader(changed.id_costcentertype_vr)).id_situacaocadastro, 1);
          assert.deepEqual(await call('patch', paths.update, { id, body: {} }), changed);
          assert.deepEqual(await call('patch', paths.update, { id, body: { costCenterTypeItems: null } }), changed);
          await call('patch', paths.update, { id, body: { costCenterTypeItems: [] }, status: 400 });
        });

        await t.test('legacy reads, empty lookup and local deletion preserve nullable fields and FK restrictions', async () => {
          const legacy = await system.prisma.costCenterType.create({ data: { description: 'Legacy', id_costcentertype_vr: 90,
            activeStatus: null, verified: false, useParticipationStore: false, useParticipationCostCenter: false, costCenterTypeItems: { create: {} } } });
          const list = await call('get', paths.list);
          assert.deepEqual(list.find(row => row.id === legacy.id).costCenterTypeItems.map(({ costCenterId, storeId, percentage, participation }) =>
            [costCenterId, storeId, percentage, participation]), [[null, null, null, null]]);
          assert.deepEqual(await call('get', paths.one, { id: legacy.id }), legacy);
          await call('get', paths.one, { id: 999999, empty: true });
          await call('delete', paths.remove, { id: legacy.id, role: 'deleter', status: 400 });
          assert.equal(await system.prisma.costCenterTypeItem.count({ where: { costCenterTypeId: legacy.id } }), 1);
          const empty = await system.prisma.costCenterType.create({ data: { description: 'Empty legacy', id_costcentertype_vr: 91,
            verified: false, useParticipationStore: false, useParticipationCostCenter: false } });
          assert.deepEqual(await call('delete', paths.remove, { id: empty.id, role: 'deleter' }), empty);
          assert.ok(await erpHeader(91));
          await call('get', paths.one, { id: empty.id, empty: true });
        });

        await t.test('a create FK failure leaves the ERP header and reusing its ID avoids a second header', async () => {
          await call('post', paths.create, { body: allocation('Orphan header', [item(9101, 99999)]), status: 400 });
          const header = (await erp.client.query('SELECT * FROM tipocentrocusto WHERE descricao = $1', ['Orphan header'])).rows[0];
          assert.ok(header);
          assert.equal(await system.prisma.costCenterType.count({ where: { id_costcentertype_vr: header.id } }), 0);
          assert.deepEqual(await erpItems(header.id), []);
          const repaired = await create(allocation('Reused header', [item()], { id_costcentertype_vr: header.id }));
          assert.equal(repaired.id_costcentertype_vr, header.id);
          assert.equal((await erpItems(header.id)).length, 1);
        });

        await t.test('an ERP failure leaves committed PDT items and a partial ERP prefix; PATCH can reconcile after repair', async () => {
          const items = [item(9101, 9201, 70), item(9102, 9202, 13), item(9101, 9202, 17)];
          await erp.client.query('ALTER TABLE centrocustoitem ADD CONSTRAINT synthetic_insert_failure CHECK (percentual <> 13)');
          let saved;
          try {
            await call('post', paths.create, { body: allocation('Interrupted ERP', items), status: 500 });
            saved = await system.prisma.costCenterType.findFirstOrThrow({ where: { description: 'Interrupted ERP' }, include: { costCenterTypeItems: true } });
            assert.equal(saved.costCenterTypeItems.length, 3);
            assert.deepEqual((await erpItems(saved.id_costcentertype_vr)).map(row => row.percentual), [70]);
            await call('post', paths.create, { body: allocation('Interrupted ERP', items, { id_costcentertype_vr: saved.id_costcentertype_vr }), status: 409 });
            assert.equal(await system.prisma.notification.count({ where: { data: { path: ['costCenterTypeId'], equals: saved.id } } }), 0);
          } finally { await erp.client.query('ALTER TABLE centrocustoitem DROP CONSTRAINT synthetic_insert_failure'); }
          await call('patch', paths.update, { id: saved.id, body: { costCenterTypeItems: items } });
          assert.deepEqual((await erpItems(saved.id_costcentertype_vr)).map(row => row.percentual), [70, 13, 17]);
          assert.equal(await system.prisma.costCenterType.count({ where: { id_costcentertype_vr: saved.id_costcentertype_vr } }), 1);
        });

        await t.test('a locally valid center missing the ERP mapping is retained locally and skipped externally', async () => {
          const created = await create(allocation('Unmapped center', [item(9103)]));
          assert.equal(await system.prisma.costCenterTypeItem.count({ where: { costCenterTypeId: created.id, costCenterId: 9103 } }), 1);
          assert.deepEqual(await erpItems(created.id_costcentertype_vr), []);
        });
        assert.deepEqual(excludedCalls, []);
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
