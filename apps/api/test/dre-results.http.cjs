const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { dreResultsOpenApi } = require('../scripts/dre-results-openapi.cjs');
const { DreController } = require('../src/adm/dre/dre.controller');
const { DreService } = require('../src/adm/dre/dre.service');
const { DreCostCenterSalesService } = require('../src/adm/dre/dre-cost-center-sales.service');
const { ParametersService } = require('../src/config/parameters/parameters.service');

const mainStore = 8701;
const otherStore = 8702;
const dryGoods = 10;
const bakery = 20;
const october = { initialDate: '2026-10-01', finalDate: '2026-10-04', storeId: mainStore };
const mixed = { ...october, initialDate: '2026-09-28', storeId: [mainStore, otherStore] };
const zeros = {
  recBruta: 0, devolucao: 0, imposto: 0, custo: 0, embalagem: 0, quebra: 0, recCom: 0,
  despesaPessoal: 0, despesaPessoalRat: 0, despesaOperacional: 0,
};
const septemberClose = { recBruta: 500, embalagem: -31, despesaPessoal: -31, despesaPessoalRat: -62, despesaOperacional: -93 };
const octoberOperational = [
  { costCenterId: dryGoods, data: {
    recBruta: 330, devolucao: -12, imposto: -30, custo: -94, embalagem: -10, quebra: -15, recCom: 20,
    despesaPessoal: -4, despesaPessoalRat: -8, despesaOperacional: -12,
  } },
  { costCenterId: bakery, data: { ...zeros, recBruta: 110, imposto: -5, custo: -20, embalagem: -2 } },
];

async function seed(prisma) {
  const seeded = await seedUsers(prisma, ['reader', 'denied']);
  const permission = await prisma.permission.upsert({
    where: { code: 'dre:consultar' },
    update: { active: true },
    create: { code: 'dre:consultar', label: 'Synthetic DRE reader' },
  });
  await prisma.userPermission.create({ data: { userId: seeded.users.reader.id, permissionId: permission.id } });
  await prisma.store.createMany({ data: [mainStore, otherStore, 8703].map(id => ({
    id, cnpj: '0000000000' + id, storeName: 'Synthetic ' + id,
  })) });
  await prisma.costCenter.createMany({ data: [0, dryGoods, bakery, 30].map(id => ({ id, description: 'Synthetic ' + id })) });
  const closed = (storeId, date, values) => ({
    ...zeros, ...values, costCenterId: dryGoods, storeId, date: new Date(date),
  });
  await prisma.monthlyResult.createMany({ data: [
    closed(mainStore, '2026-09-29', septemberClose),
    closed(mainStore, october.initialDate, { recBruta: 900 }), // reversed result at midnight UTC
    closed(otherStore, '2026-10-03', { recBruta: 700 }),
    closed(otherStore, '2026-08-01', { recBruta: 100, despesaPessoal: -999 }),
    closed(8703, '2026-10-01', { recBruta: 9000 }),
  ] });
  await prisma.monthlyResultConsolidation.createMany({ data: [
    { storeId: mainStore, month: new Date('2026-09-01'), status: 'CONSOLIDATED' },
    { storeId: mainStore, month: new Date(october.initialDate), status: 'REVERSED' },
    { storeId: otherStore, month: new Date('2026-08-01'), status: 'REVERSED' },
  ] });
  for (const [code, type, value] of [
    ['dre.considera_quebra_negativa', 'BOOL', 'false'],
    ['dre.prov_perda_secos', 'DECIMAL', '2'],
  ]) {
    await prisma.parameterDefinition.create({ data: {
      code, type, scope: 'GLOBAL', description: 'Synthetic ' + code,
      values: { create: { tenantKey: 'GLOBAL', value } },
    } });
  }
  return seeded;
}

test('DRE totals use the saved PDT values and real operational SQL over authenticated HTTP', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('dre_ops');
    await erp.client.query(await readFile(path.join(__dirname, 'support/dre-operational.sql'), 'utf8'));
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database, TZ: 'America/Sao_Paulo' }, async () => {
      assert.equal(new Date(2026, 9, 1).toISOString(), '2026-10-01T03:00:00.000Z');
      const system = await createAuthenticatedApplication({
        controllers: [DreController], providers: [DreService, DreCostCenterSalesService, ParametersService], seed,
      });
      try {
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await dreResultsOpenApi());
        async function login(role) {
          const response = await http.post('/api/auth/login')
            .send({ email: system.users[role].email, password: system.password }).expect(201);
          return response.body.accessToken;
        }
        const [reader, denied] = await Promise.all([login('reader'), login('denied')]);
        async function get(suffix, query = october, status = 200, token = reader) {
          const route = '/api/dre/' + suffix;
          const req = http.get(route).query(query);
          if (token) req.auth(token, { type: 'bearer' });
          const response = await req.expect(status);
          validate('get', route, response);
          return response.body;
        }
        async function withProvision(value, run) {
          const parameters = system.prisma.parameterValue;
          const original = await parameters.findFirstOrThrow({
            where: { definition: { code: 'dre.prov_perda_secos' }, tenantKey: 'GLOBAL' },
          });
          const where = { id: original.id };
          await parameters.update({ where, data: { value } });
          try {
            await run();
          } finally {
            await parameters.update({ where, data: { value: original.value } });
          }
        }

        await t.test('the three routes enforce JWT, dre:consultar and query validation', async () => {
          for (const route of ['consolidated-dre', 'not-consolidated-dre', 'unified']) {
            await get(route, october, 401, null);
            await get(route, october, 403, denied);
            await get(route, { ...october, storeId: undefined }, 400);
            await get(route, { ...october, initialDate: 'invalid', costCenterId: 'invalid' }, 400);
          }
        });

        await t.test('the partial operational read combines five ERP queries with PDT projections and redistributes center zero before filtering', async () => {
          const rows = await get('not-consolidated-dre');
          assert.deepEqual(rows.sort((a, b) => a.costCenterId - b.costCenterId), octoberOperational);
          assert.deepEqual(await get('not-consolidated-dre', { ...october, costCenterId: dryGoods }), [octoberOperational[0]]);
          assert.deepEqual(await get('not-consolidated-dre', { ...october, costCenterId: 30 }), []);
        });

        async function assertLossesWithoutSales() {
          const query = {
            storeId: mainStore, costCenterId: dryGoods, initialDate: '2026-11-01', finalDate: '2026-11-07',
          };
          for (const route of ['not-consolidated-dre', 'unified']) {
            const rows = await get(route, query);
            assert.deepEqual(rows.map(({ costCenterId, data }) => ({
              costCenterId, recBruta: data.recBruta, quebra: data.quebra,
            })), [{ costCenterId: dryGoods, recBruta: 0, quebra: -7 }]);
          }
        }

        await t.test('dry goods retain recorded losses when there are no sales', assertLossesWithoutSales);

        await t.test('dry goods apply 2.5 percent to sales before redistribution with either decimal separator', async () => {
          for (const [text, TZ] of [['2.5', 'America/Sao_Paulo'], ['2,5', 'America/Sao_Paulo'], ['2,5', 'UTC']]) {
            await withProvision(text, async () => {
              await withEnvironment({ TZ }, async () => {
                for (const route of ['not-consolidated-dre', 'unified']) {
                  const [row] = await get(route, { ...october, costCenterId: dryGoods });
                  // The provision uses 300 in sales, before center zero adds 30.
                  assert.equal(row.data.recBruta, 330);
                  assert.equal(row.data.quebra, -9 - 300 * 0.025, [route, TZ, text].join(' '));
                }
              });
            });
          }
          await withProvision('2,5', assertLossesWithoutSales);
        });

        await t.test('an invalid stored provision stops operational reads without leaking the text or blocking closed results', async () => {
          await withProvision('2.5-marcador-sintetico', async () => {
            for (const route of ['not-consolidated-dre', 'unified']) {
              const error = await get(route, october, 500);
              assert.equal(error.statusCode, 500);
              assert.match(error.message, /^Failed to retrieve (not consolidated|unified) dre data\./);
              assert.doesNotMatch(JSON.stringify(error), /marcador-sintetico/);
            }
            await assertLossesWithoutSales();
            assert.deepEqual(await get('consolidated-dre'), [{ costCenterId: dryGoods, data: { ...zeros, recBruta: 900 } }]);
            assert.deepEqual(await get('unified', { ...october, storeId: otherStore }), [
              { costCenterId: dryGoods, data: { ...zeros, recBruta: 700 } },
            ]);
          });
        });

        await t.test('finite rates cannot turn losses into JSON null during the calculation or redistribution', async () => {
          for (const percentage of ['1e308', '1e306']) {
            await withProvision(percentage, async () => {
              const error = await get('not-consolidated-dre', october, 500);
              assert.equal(error.statusCode, 500);
              assert.ok(!JSON.stringify(error).includes(percentage));
            });
          }
        });

        await t.test('month end uses recorded packaging and the full personnel and operating expense estimate', async () => {
          const rows = await get('not-consolidated-dre', { ...october, finalDate: '2026-10-31', costCenterId: dryGoods });
          assert.deepEqual(rows, [{ costCenterId: dryGoods, data: {
            ...octoberOperational[0].data, recBruta: 1236.92, embalagem: -13.38, quebra: -33,
            despesaPessoal: -31, despesaPessoalRat: -62, despesaOperacional: -93,
          } }]);
        });

        await t.test('the unified read chooses explicit, reversed and inferred sources per store inside partial months', async () => {
          const rows = await get('unified', { ...mixed, finalDate: '2026-10-04T23:59:00-03:00', costCenterId: '10,20' });
          assert.deepEqual(rows.sort((a, b) => a.costCenterId - b.costCenterId), [
            { costCenterId: dryGoods, data: {
              ...octoberOperational[0].data, recBruta: 1730, embalagem: -41,
              despesaPessoal: -35, despesaPessoalRat: -70, despesaOperacional: -105,
            } },
            octoberOperational[1],
          ]);
          assert.deepEqual(await get('unified', { ...october, storeId: otherStore, finalDate: '2026-10-02' }), []);
        });

        await t.test('the packaging projection also uses the previous month in UTC', async () => {
          await withEnvironment({ TZ: 'UTC' }, async () => {
            const [operational] = await get('not-consolidated-dre', { ...october, costCenterId: dryGoods });
            const [unified] = await get('unified', { ...mixed, costCenterId: dryGoods });
            assert.equal(operational.data.embalagem, -10);
            assert.equal(unified.data.embalagem, -41);
          });
        });

        await t.test('the direct saved read ignores close status and the unified read leaves rows and statuses unchanged', async () => {
          const prisma = system.prisma;
          const rows = () => prisma.monthlyResult.findMany({ orderBy: { id: 'asc' } });
          const statuses = () => prisma.monthlyResultConsolidation.findMany({ orderBy: { id: 'asc' } });
          const before = await Promise.all([rows(), statuses()]);
          const result = await get('consolidated-dre', { ...october, storeId: '8701,8702', costCenterId: dryGoods });
          assert.deepEqual(result, [{ costCenterId: dryGoods, data: { ...zeros, recBruta: 1600 } }]);
          await get('unified', mixed);
          assert.deepEqual(await Promise.all([rows(), statuses()]), before);
        });

        await t.test('ERP read failure is explicit and the saved route still works', async () => {
          await erp.client.query('REVOKE SELECT ON venda FROM pdt_catalog');
          for (const route of ['not-consolidated-dre', 'unified']) {
            const error = await get(route, october, 500);
            assert.equal(error.statusCode, 500);
            assert.match(error.message, /^Failed to retrieve (not consolidated|unified) dre data\./);
          }
          assert.deepEqual(await get('consolidated-dre'), [{ costCenterId: dryGoods, data: { ...zeros, recBruta: 900 } }]);
          assert.deepEqual(await get('unified', { ...october, storeId: otherStore }), [
            { costCenterId: dryGoods, data: { ...zeros, recBruta: 700 } },
          ]);
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
