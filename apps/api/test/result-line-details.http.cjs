const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { resultLineDetailsOpenApi } = require('../scripts/result-line-details-openapi.cjs');
const { ResultLinesController } = require('../src/adm/dre/result-lines/result-lines.controller');
const { ResultLinesService } = require('../src/adm/dre/result-lines/result-lines.service');
const { DreService } = require('../src/adm/dre/dre.service');
const { PgService } = require('../src/db/pg/pg.service');

const root = '/api/dre/result-lines';
const fixedRoute = root + '/recBruta/details';
const variableRoute = root + '/{lineId}/details';
const mainStore = 8641;
const otherStore = 8642;
const outsideStore = 8643;
const center = 8651;
const otherCenter = 8652;
const october = '2026-10-01';
const vrDreTerms = [{ vrDreId: 6, multiplier: 1 }, { vrDreId: 7, multiplier: -1 }];
const recComSource = { sourceField: 'recCom', vrDreTerms, vrExcludedAccountIds: [102] };
const mixedQuery = { initialDate: '2026-09-28', finalDate: '2026-10-04', storeIds: [otherStore, mainStore], costCenterIds: [center] };

async function seed(prisma) {
  const seeded = await seedUsers(prisma, ['reader', 'denied']);
  const permission = await prisma.permission.upsert({
    where: { code: 'dre:consultar' },
    update: { active: true },
    create: { code: 'dre:consultar', label: 'Synthetic reader' },
  });
  await prisma.userPermission.create({
    data: { userId: seeded.users.reader.id, permissionId: permission.id },
  });
  await prisma.store.createMany({ data: [mainStore, otherStore, outsideStore].map(id => ({
    id, cnpj: '0000000000' + id, storeName: 'Synthetic ' + id,
  })) });
  await prisma.costCenter.createMany({ data: [center, otherCenter].map(id => ({ id, description: 'Synthetic ' + id })) });
  const direct = (lineId, sourceConfig = { sourceField: lineId, vrDreTerms: [vrDreTerms[0]] }) => ({
    lineId, order: 1, label: 'Synthetic ' + lineId, sourceType: 'DIRECT_FIELD', format: 'money', sourceConfig,
  });
  await prisma.dailyResultLineConfig.createMany({ data: [
    direct('recBruta'), direct('recCom', recComSource), direct('despesaPessoal'),
    { ...direct('custo'), detailConfig: { enabled: false } },
    { ...direct('quebra'), active: false },
  ] });
  await prisma.monthlyResultConsolidation.createMany({ data: [
    { storeId: mainStore, month: new Date('2026-09-01'), status: 'CONSOLIDATED' },
    { storeId: mainStore, month: new Date(october), status: 'REVERSED' },
  ] });
  const saved = {
    costCenterId: center, recBruta: 900, recCom: 900, devolucao: 0, imposto: 0, custo: 0,
    embalagem: 0, quebra: 0, despesaPessoal: 0, despesaOperacional: 0,
  };
  await prisma.monthlyResult.createMany({ data: [
    { ...saved, storeId: mainStore, date: new Date(october) },
    { ...saved, storeId: otherStore, date: new Date('2026-10-03') },
  ] });
  return seeded;
}

async function seedErp(erp) {
  await erp.client.query(await readFile(path.join(__dirname, 'support/dre-accounting.sql'), 'utf8'));
  await erp.client.query(`
    INSERT INTO contabilidade.dre VALUES (6, 'Synthetic main DRE', 1, false, 1, 2), (7, 'Synthetic signed DRE', 1, false, 2, 2);
    INSERT INTO contabilidade.dreitem VALUES (1, 6, 101, NULL), (2, 6, 102, NULL), (3, 7, 103, NULL);
    INSERT INTO contacontabilfiscal VALUES (101, 'Synthetic included account'), (102, 'Synthetic excluded account'), (103, NULL);
    INSERT INTO tipoorigemcontabilidade VALUES (1, 'Synthetic journal'), (2, NULL), (16, 'Excluded origin');
    REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    GRANT USAGE ON SCHEMA public, contabilidade TO pdt_catalog;
    GRANT SELECT ON ALL TABLES IN SCHEMA public, contabilidade TO pdt_catalog;
  `);
  await erp.client.query(`
    INSERT INTO contabilidade VALUES
      (1, $1, '2026-09-28', 1), (2, $2, '2026-09-29', 1),
      (3, $1, '2026-09-30', 1), (4, $1, '2026-09-30', 16),
      (5, $1, '2026-10-01', 2), (6, $2, '2026-10-03', 1),
      (7, $1, '2026-09-27', 1), (8, $3, '2026-09-28', 1), (9, $2, '2026-10-05', 1);
  `, [mainStore, otherStore, outsideStore]);
  await erp.client.query(`
    INSERT INTO contabilidadelancamento VALUES
      (11, 1, 101, 2, 100, '  Synthetic split  '), (12, 2, 101, 0, 40, 'Cross-store allocation'),
      (13, 3, 102, 0, 50, 'Excluded by current config'), (14, 3, 103, 1, 10, NULL),
      (15, 4, 101, 0, 999, 'Excluded by origin'), (16, 5, 101, 0, 200, NULL),
      (17, 6, 101, 0, 80, 'Inferred close'), (18, 7, 101, 0, 999, 'Before range'),
      (19, 8, 101, 0, 999, 'Outside stores'), (20, 9, 101, 0, 999, 'After range');
  `);
  await erp.client.query(`
    INSERT INTO contabilidadelancamentocentrocusto VALUES
      (11, $1, 0, 60), (11, $2, 0, 40), (12, $1, $3, 50), (17, $1, 0, 100);
  `, [center, otherCenter, mainStore]);
}

test('result line details select accounting and operational data over authenticated HTTP', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('dre_details');
    await seedErp(erp);
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database }, async () => {
      const operationalRequests = [];
      const operational = {
        async getNotConsolidatedDre(dto) {
          operationalRequests.push(dto);
          const recCom = dto.storeId[0] === mainStore ? 17.126 : -12.34;
          return [{ costCenterId: center, data: { recCom } }, { costCenterId: otherCenter, data: { recCom: 0 } }];
        },
      };
      const system = await createAuthenticatedApplication({
        controllers: [ResultLinesController],
        providers: [ResultLinesService, { provide: DreService, useValue: operational }],
        seed,
      });
      try {
        const { prisma, app } = system;
        const http = request(app.getHttpServer());
        const validate = responseContract(await resultLineDetailsOpenApi());
        async function login(role) {
          const response = await http.post('/api/auth/login')
            .send({ email: system.users[role].email, password: system.password }).expect(201);
          return response.body.accessToken;
        }
        const [reader, denied] = await Promise.all([login('reader'), login('denied')]);
        async function get(lineId, query = mixedQuery, status = 200, token = reader) {
          const route = lineId === null ? fixedRoute : variableRoute;
          const url = lineId === null ? route : route.replace('{lineId}', encodeURIComponent(lineId));
          const req = http.get(url).query(query);
          if (token) req.auth(token, { type: 'bearer' });
          const response = await req.expect(status);
          validate('get', route, response);
          return response.body;
        }

        await t.test('both routes enforce JWT and reject unsupported, disabled or invalid lookup requests', async () => {
          for (const routeLine of [null, 'recCom']) {
            await get(routeLine, mixedQuery, 401, null);
            await get(routeLine, mixedQuery, 403, denied);
          }
          assert.match((await get('arbitrary', mixedQuery, 400)).message, /nao suportado/);
          assert.match((await get('custo', mixedQuery, 400)).message, /nao esta habilitado/);
          assert.match((await get('quebra', mixedQuery, 400)).message, /nao esta configurada ou ativa/);
          await get('recCom', { ...mixedQuery, initialDate: 'bad input' }, 400);
          await get('recCom', { ...mixedQuery, initialDate: '2026-10-06' }, 400);
          await get('recCom', { ...mixedQuery, storeIds: '0,-1,1.5' }, 400);
          assert.deepEqual(operationalRequests, []);
        });

        await t.test('the recBruta alias shares filters and retains the date portion of an ISO timestamp', async () => {
          const query = {
            initialDate: '2026-09-28T23:59:59-03:00', finalDate: '2026-09-28',
            storeIds: String(mainStore), storeId: [mainStore, 0, -1, 1.5],
            costCenterId: center + ',0',
          };
          const received = await get(null, query);
          assert.deepEqual(await get(' recBruta ', query), received);
          assert.deepEqual([received.lineId, received.detailLevel, received.writesEnabled], ['recBruta', 1, false]);
          assert.deepEqual(received.items.map(item => [item.date, item.storeId, item.costCenterId, item.description]), [
            ['2026-09-28', mainStore, center, 'Synthetic split'],
          ]);
          assert.deepEqual(received.totals, { debitValue: 1.2, creditValue: 60, value: 58.8 });
        });

        await t.test('explicit and inferred monthly status route each store and date slice independently', async () => {
          operationalRequests.length = 0;
          const detail = await get('recCom');
          assert.deepEqual(detail.items.map(item => [item.date, item.storeId, item.source, item.value]), [
            ['2026-09-28', mainStore, 'CONSOLIDATED', 58.8],
            ['2026-09-28', otherStore, 'NOT_CONSOLIDATED', -12.34],
            ['2026-09-29', mainStore, 'CONSOLIDATED', 20],
            ['2026-09-30', mainStore, 'CONSOLIDATED', -9],
            ['2026-10-01', mainStore, 'NOT_CONSOLIDATED', 17.13],
            ['2026-10-03', otherStore, 'CONSOLIDATED', 80],
          ]);
          assert.deepEqual(operationalRequests, [
            { storeId: [otherStore], costCenterId: [center], initialDate: '2026-09-28', finalDate: '2026-09-30' },
            { storeId: [mainStore], costCenterId: [center], initialDate: october, finalDate: '2026-10-04' },
          ]);
          const allocation = detail.items[2];
          assert.deepEqual([allocation.sourceStoreId, allocation.allocationStoreId, allocation.allocationCostCenterId, allocation.allocationPercent],
            [otherStore, mainStore, center, 50]);
          const signed = detail.items[3];
          assert.deepEqual([signed.costCenterId, signed.accountDescription, signed.description, signed.debitValue, signed.creditValue],
            [null, null, 'Synthetic signed DRE', 10, 1]);
          assert.equal('accountId' in detail.items[1], false);
          assert.deepEqual(detail.totals, { debitValue: 23.54, creditValue: 178.13, value: 154.59 });
        });

        await t.test('personnel expenses use accounting even for a reversed month', async () => {
          const before = operationalRequests.length;
          const detail = await get('despesaPessoal', {
            initialDate: october, finalDate: october, storeIds: mainStore, costCenterIds: center,
          });
          assert.equal(operationalRequests.length, before);
          assert.deepEqual(detail.items.map(item => [item.source, item.origin, item.costCenterId, item.value]), [
            ['CONSOLIDATED', 'VRMaster', null, 200],
          ]);
        });

        await t.test('current reconciliation terms and exclusions affect detail without changing stored monthly values', async () => {
          const rows = () => prisma.monthlyResult.findMany({ orderBy: { id: 'asc' } });
          const statuses = () => prisma.monthlyResultConsolidation.findMany({ orderBy: { id: 'asc' } });
          const before = await rows();
          const beforeStatuses = await statuses();
          await prisma.dailyResultLineConfig.update({
            where: { lineId: 'recCom' },
            data: { sourceConfig: {
              sourceField: 'recCom',
              dreReconciliationGroups: [{ groupId: 'synthetic', localLineIds: ['recCom'], vrDreTerms }],
            } },
          });
          try {
            const detail = await get('recCom');
            assert.equal(detail.items.find(item => item.accountId === 102)?.value, 50);
            assert.equal(detail.items.find(item => item.accountId === 103)?.value, -9);
            assert.equal(detail.totals.value, 204.59);
            assert.deepEqual(await rows(), before);
            assert.deepEqual(await statuses(), beforeStatuses);
          } finally {
            await prisma.dailyResultLineConfig.update({ where: { lineId: 'recCom' }, data: { sourceConfig: recComSource } });
          }
        });

        await t.test('the ERP role stays read-only and a failed accounting query does not switch sources', async () => {
          const pg = app.get(PgService);
          const privilege = await pg.query(`
            SELECT current_setting('transaction_read_only') AS read_only,
              has_table_privilege(current_user, 'contabilidadelancamento', 'SELECT') AS can_read,
              has_table_privilege(current_user, 'contabilidadelancamento', 'INSERT,UPDATE,DELETE') AS can_write
          `);
          assert.deepEqual(privilege.rows[0], { read_only: 'on', can_read: true, can_write: false });
          await erp.client.query('REVOKE SELECT ON contabilidadelancamento FROM pdt_catalog');
          try {
            const before = operationalRequests.length;
            await get('recCom', { initialDate: '2026-09-28', finalDate: '2026-09-30', storeIds: mainStore }, 500);
            assert.equal(operationalRequests.length, before);
            const detail = await get('recCom', { initialDate: october, finalDate: october, storeIds: mainStore });
            assert.deepEqual(detail.items.map(item => item.source), ['NOT_CONSOLIDATED']);
          } finally {
            await erp.client.query('GRANT SELECT ON contabilidadelancamento TO pdt_catalog');
          }
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
