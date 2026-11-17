const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { costCenterComparativeOpenApi } = require('../scripts/cost-center-comparative-openapi.cjs');
const { CostCenterComparativeController } = require('../src/adm/cost-center-comparative/cost-center-comparative.controller');
const { CostCenterComparativeService } = require('../src/adm/cost-center-comparative/cost-center-comparative.service');

test('the sales comparative preserves SQL periods, calculations and HTTP access on disposable PostgreSQL', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('comparative');
    await erp.client.query(readFileSync(require.resolve('./support/cost-center-comparative.sql'), 'utf8'));
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database }, async () => {
      const system = await createAuthenticatedApplication({
        controllers: [CostCenterComparativeController], providers: [CostCenterComparativeService],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['reader', 'denied']);
          await prisma.store.create({ data: { id: 9201, cnpj: 'synthetic-9201', storeName: 'Synthetic store' } });
          const permission = await prisma.permission.create({ data: {
            code: 'cost-center-comparative:consultar', label: 'Synthetic comparative access',
          } });
          await prisma.userPermission.create({ data: {
            userId: result.users.reader.id, permissionId: permission.id, storeId: 9201,
          } });
          return result;
        },
      });
      try {
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await costCenterComparativeOpenApi());
        const route = '/api/cost-center-comparative';
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          const login = await http.post('/api/auth/login').send({ email: user.email, password: system.password }).expect(201);
          tokens[role] = login.body.accessToken;
        }
        const query = { storeId: '9201,9202', initialDate: '2025-05-10', finalDate: '2025-05-20', mode: 'range' };
        const call = async (parameters = query, { status = 200, token = tokens.reader } = {}) => {
          const operation = http.get(route).query(parameters);
          if (token) operation.auth(token, { type: 'bearer' });
          const response = await operation.expect(status);
          validate('get', route, response);
          return response.body;
        };
        const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
        const snapshot = async () => (await erp.client.query(`
          SELECT
            (SELECT jsonb_agg(m ORDER BY mercadologico1, mercadologico2, nivel) FROM mercadologico m) AS departments,
            (SELECT jsonb_agg(p ORDER BY id) FROM produto p) AS products,
            (SELECT jsonb_agg(v ORDER BY id) FROM venda v) AS sales
        `)).rows[0];
        const before = await snapshot();

        await t.test('JWT and the consultation permission are checked before query validation and ERP access', async () => {
          await erp.client.query('REVOKE SELECT ON venda FROM pdt_catalog');
          try {
            await call({}, { token: null, status: 401 });
            await call({}, { token: 'invalid-token', status: 401 });
            await call({}, { token: tokens.denied, status: 403 });
            await system.prisma.user.update({ where: { id: system.users.reader.id }, data: { activeStatus: false } });
            await call(query, { status: 401 });
          } finally {
            await system.prisma.user.update({ where: { id: system.users.reader.id }, data: { activeStatus: true } });
            await erp.client.query('GRANT SELECT ON venda TO pdt_catalog');
          }
        });

        await t.test('invalid filters are rejected and the current coercion accepts repeated stores and uppercase mode', async () => {
          for (const key of Object.keys(query)) {
            const incomplete = { ...query };
            delete incomplete[key];
            await call(incomplete, { status: 400 });
          }
          for (const override of [{ storeId: 'invalid' }, { initialDate: 'invalid' }, { finalDate: 'invalid' },
            { mode: 'other' }, { storeId: ['9201,9202', '9201'] }]) {
            await call({ ...query, ...override }, { status: 400 });
          }
          const expected = await call();
          assert.deepEqual(await call({ ...query, storeId: ['9201', '9202'], mode: 'RANGE' }), expected);
          assert.deepEqual(await call({ ...query, storeId: '9201,9201,9202', extra: 'ignored' }), expected);
          assert.deepEqual(await call({ ...query, storeId: '' }), []);
        });

        await t.test('range combines selected stores, includes the final day and keeps historical-only sales in the denominator', async () => {
          const rows = await call();
          assert.equal(rows.length, 3);
          const grocery = rows.find(row => row.costCenterId === 1);
          assert.deepEqual(grocery, {
            costCenterId: 1, departmentVrId1: 1, departmentVrDesc: 'Synthetic grocery',
            saleValue: 150, saleValuePastPeriodData: 100, percMA: 50, saleValuePastYearPeriodData: 50,
            percAA: 200, partLastYear: 50, part: 60, tendencia: 232.5,
          });
          const bread = rows.find(row => row.departmentVrDesc === 'Synthetic bread');
          const cake = rows.find(row => row.departmentVrDesc === 'Synthetic cake');
          assert.deepEqual([bread.costCenterId, bread.departmentVrId1, bread.saleValue, bread.saleValuePastPeriodData,
            bread.saleValuePastYearPeriodData, bread.partLastYear, bread.part, bread.tendencia], [3, 1, 60, 30, 20, 20, 24, 93]);
          close(bread.percMA, 100);
          close(bread.percAA, 200);
          assert.deepEqual([cake.costCenterId, cake.departmentVrId1, cake.saleValue, cake.saleValuePastPeriodData,
            cake.saleValuePastYearPeriodData, cake.percMA, cake.percAA, cake.partLastYear, cake.part, cake.tendencia],
          [3, 2, 40, 0, 0, 0, 0, 0, 16, 62]);
          assert.equal(rows.reduce((total, row) => total + row.partLastYear, 0), 70);
          assert.equal(rows.some(row => row.costCenterId === 2), false);
        });

        await t.test('the existing permission check allows querying stores beyond the store attached to the grant', async () => {
          const rows = await call({ ...query, storeId: '9202' });
          assert.equal(rows.length, 2);
          assert.equal(rows.find(row => row.costCenterId === 1).saleValue, 50);
          assert.equal(rows.find(row => row.departmentVrDesc === 'Synthetic cake').saleValue, 40);
          assert.equal(await system.prisma.store.count({ where: { id: 9202 } }), 0);
        });

        await t.test('month selects the complete initial month including leap day and uses complete comparison months', async () => {
          const parameters = { storeId: '9201', initialDate: '2024-02-15', finalDate: '2025-12-01', mode: 'month' };
          const [row] = await call(parameters);
          assert.equal(row.saleValue, 30);
          assert.equal(row.saleValuePastPeriodData, 15);
          assert.equal(row.saleValuePastYearPeriodData, 6);
          assert.equal(row.tendencia, 30);
          assert.equal(row.percMA, 100);
          assert.equal(row.percAA, 400);
          assert.equal(row.part, 100);
          assert.equal(row.partLastYear, 100);
          assert.deepEqual(await call({ ...parameters, finalDate: '2020-01-01' }), [row]);
        });

        await t.test('multi-month ranges shift the previous interval by its calendar month width', async () => {
          const [row] = await call({ storeId: '9201', initialDate: '2021-11-15', finalDate: '2021-12-15', mode: 'range' });
          assert.equal(row.saleValue, 400);
          assert.equal(row.saleValuePastPeriodData, 200);
          assert.equal(row.saleValuePastYearPeriodData, 100);
          assert.equal(row.percMA, 100);
          assert.equal(row.percAA, 300);
          close(row.tendencia, 400 / 15 * 31);
        });

        await t.test('end-of-month comparison keeps the existing JavaScript calendar overflow', async () => {
          const [row] = await call({ storeId: '9201', initialDate: '2020-03-31', finalDate: '2020-03-31', mode: 'range' });
          assert.equal(row.saleValue, 62);
          assert.equal(row.saleValuePastPeriodData, 31);
          assert.equal(row.saleValuePastYearPeriodData, 31);
          assert.equal(row.tendencia, 62);
        });

        await t.test('unassigned centers, zero bases, empty selections and reversed ranges keep their current results', async () => {
          const rows = await call({ storeId: '9201', initialDate: '2022-07-01', finalDate: '2022-07-01', mode: 'range' });
          const unassigned = rows.find(row => row.costCenterId === 0);
          const zero = rows.find(row => row.costCenterId === 4);
          assert.equal(unassigned.saleValue, 10);
          assert.equal(unassigned.tendencia, 310);
          assert.equal(unassigned.part, 100);
          assert.deepEqual([zero.saleValue, zero.percMA, zero.percAA, zero.part, zero.partLastYear], [0, 0, 0, 0, 0]);
          assert.deepEqual(await call({ ...query, storeId: '9999' }), []);
          assert.deepEqual(await call({ ...query, initialDate: query.finalDate, finalDate: query.initialDate }), []);
          assert.deepEqual(await snapshot(), before);
          assert.equal(await system.prisma.costCenter.count(), 0);
        });

        await t.test('ERP access stays read-only and query failures keep the existing HTTP error', async () => {
          const { rows: [privileges] } = await erp.client.query(`
            SELECT has_table_privilege('pdt_catalog', 'venda', 'INSERT,UPDATE,DELETE') AS write,
              has_schema_privilege('pdt_catalog', 'public', 'CREATE') AS ddl
          `);
          assert.deepEqual(privileges, { write: false, ddl: false });
          await erp.client.query('REVOKE SELECT ON venda FROM pdt_catalog');
          try {
            const error = await call(query, { status: 500 });
            assert.equal(error.message, 'Failed to retrieve cost center sales data. Please try again later.');
            assert.equal(JSON.stringify(error).includes('SELECT'), false);
          } finally {
            await erp.client.query('GRANT SELECT ON venda TO pdt_catalog');
          }
          assert.equal((await call()).length, 3);
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
