const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { dailyResultConsolidationOpenApi } = require('../scripts/daily-result-consolidation-openapi.cjs');
const { DailyResultConsolidationController } = require('../src/adm/dre/daily-result-consolidation/daily-result-consolidation.controller');
const { DailyResultConsolidationService } = require('../src/adm/dre/daily-result-consolidation/daily-result-consolidation.service');
const { MonthlyResultConsolidationsController } = require('../src/adm/dre/monthly-result-consolidations/monthly-result-consolidations.controller');
const { MonthlyResultConsolidationsService } = require('../src/adm/dre/monthly-result-consolidations/monthly-result-consolidations.service');
const { FiscalIntegrationStatusService } = require('../src/fiscal/integration/fiscal-integration-status.service');
const { DreService } = require('../src/adm/dre/dre.service');

const previewPath = '/api/dre/consolidation/dry-run';
const confirmPath = '/api/dre/consolidation/confirm';
const statusPath = '/api/dre/monthly-result-consolidations';
const reversePath = statusPath + '/reverse';
const storeId = 7801;
const legacyStoreId = 7802;
const missingStoreId = 7803;
const centers = [7810, 7820];
const competence = { storeId, month: '2026-10' };
const legacyCompetence = { storeId: legacyStoreId, month: '2026-09' };
const fields = [
  'recBruta', 'devolucao', 'imposto', 'custo', 'embalagem', 'quebra',
  'recCom', 'despesaPessoal', 'despesaPessoalRat', 'despesaOperacional',
];
const values = value => Object.fromEntries(fields.map(field => [field, value]));
const sourceConfig = lineId => ({
  sourceField: lineId,
  distributionStrategy: 'PDT_RESULT_WITH_DIFFERENCE_APPORTIONMENT',
  vrDreTerms: [{ vrDreId: 6, multiplier: 1 }],
});

async function seed(prisma) {
  const seeded = await seedUsers(prisma, ['reader', 'operator']);
  for (const [role, code] of [['reader', 'dre:consultar'], ['operator', 'dre:consolidar']]) {
    const permission = await prisma.permission.upsert({
      where: { code }, update: { active: true }, create: { code, label: 'Synthetic ' + role },
    });
    await prisma.userPermission.create({
      data: { userId: seeded.users[role].id, permissionId: permission.id },
    });
  }
  await prisma.store.createMany({ data: [
    { id: storeId, cnpj: '00000000007801', storeName: 'Synthetic main' },
    { id: legacyStoreId, cnpj: '00000000007802', description: 'Synthetic legacy' },
  ] });
  await prisma.costCenter.createMany({ data: centers.map(id => ({ id, description: 'Synthetic center ' + id })) });
  await prisma.dailyResultLineConfig.createMany({ data: fields.map((lineId, order) => ({
    lineId, label: 'Synthetic ' + lineId, order, format: 'money', sourceType: 'DIRECT_FIELD',
    sourceConfig: sourceConfig(lineId),
  })) });
  await prisma.monthlyResult.createMany({ data: [
    { ...values(5), storeId: legacyStoreId, costCenterId: centers[0], date: new Date('2026-09-19') },
    { ...values(5), storeId: legacyStoreId, costCenterId: centers[0], date: new Date('2026-10-19') },
  ] });
  await prisma.monthlyResultConsolidation.create({
    data: { storeId: legacyStoreId, month: new Date('2026-10-01'), status: 'NOT_CONSOLIDATED' },
  });
  return seeded;
}

async function seedErp(client) {
  await client.query(await readFile(path.join(__dirname, 'support/dre-accounting.sql'), 'utf8'));
  await client.query(`
    CREATE TABLE contabilidade.integracao (data DATE, fiscal BOOLEAN);
    INSERT INTO contabilidade.integracao
      SELECT day, true
      FROM generate_series(date '2026-10-01', date '2026-10-31', interval '1 day') AS day
      WHERE day::date <> date '2026-10-09';
    INSERT INTO contabilidade.integracao VALUES ('2026-10-10', NULL);
    INSERT INTO contabilidade.dre VALUES (6, 'Synthetic DRE', 1, false, 1, 2);
    INSERT INTO contacontabilfiscal VALUES (101, 'Included'), (102, 'Excluded later');
    INSERT INTO contabilidade.dreitem VALUES (1, 6, 101, NULL), (2, 6, 102, NULL);
    INSERT INTO tipoorigemcontabilidade VALUES (1, 'Synthetic entry');
    REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    GRANT USAGE ON SCHEMA public, contabilidade TO pdt_catalog;
    GRANT SELECT ON ALL TABLES IN SCHEMA public, contabilidade TO pdt_catalog;
  `);
  await client.query("INSERT INTO contabilidade VALUES (1, $1, '2026-10-04', 1)", [storeId]);
  await client.query(`
    INSERT INTO contabilidadelancamento VALUES (1, 1, 101, 0, 120, 'Included'), (2, 1, 102, 0, 30, 'Excluded later');
  `);
  await client.query(
    'INSERT INTO contabilidadelancamentocentrocusto VALUES (1, $1, 0, 60), (1, $2, 0, 40), (2, $1, 0, 100)',
    centers,
  );
}

test('monthly consolidation proves fiscal gating, status and database effects over real HTTP', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('dre_close');
    await seedErp(erp.client);
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database }, async () => {
      const operationalRequests = [];
      const system = await createAuthenticatedApplication({
        controllers: [DailyResultConsolidationController, MonthlyResultConsolidationsController],
        providers: [
          DailyResultConsolidationService, MonthlyResultConsolidationsService, FiscalIntegrationStatusService,
          { provide: DreService, useValue: { getNotConsolidatedDre: async dto => {
            operationalRequests.push(dto);
            return centers.map((costCenterId, index) => ({ costCenterId, data: values(index === 0 ? 60 : 40) }));
          } } },
        ],
        seed,
      });
      try {
        const { prisma } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await dailyResultConsolidationOpenApi());
        const login = async role => (await http.post('/api/auth/login')
          .send({ email: system.users[role].email, password: system.password }).expect(201)).body.accessToken;
        const [reader, operator] = await Promise.all([login('reader'), login('operator')]);
        async function call(method, url, status, { token = operator, body, query } = {}) {
          const req = http[method](url);
          if (token) req.auth(token, { type: 'bearer' });
          if (body !== undefined) req.send(body);
          if (query) req.query(query);
          const response = await req.expect(status);
          validate(method, url, response);
          return response.body;
        }
        const list = (query, status = 200) => call('get', statusPath, status, { token: reader, query });
        const preview = (body, status = 201) => call('post', previewPath, status, { body });
        const confirm = (body, status = 200) => call('post', confirmPath, status, { body });
        const reverse = (body, status = 200) => call('post', reversePath, status, { body });
        const rows = (id = storeId) => prisma.monthlyResult.findMany({ where: { storeId: id }, orderBy: { id: 'asc' } });
        const statusRows = () => prisma.monthlyResultConsolidation.findMany({ where: { storeId } });
        const current = async () => (await list({ initialMonth: competence.month, finalMonth: competence.month, storeIds: storeId }))[0];

        await t.test('route permissions and input validation are independent of the ERP', async () => {
          for (const [method, url] of [['post', previewPath], ['post', confirmPath], ['get', statusPath], ['post', reversePath]]) {
            await call(method, url, 401, { token: null });
            await call(method, url, 403, { token: method === 'get' ? operator : reader });
          }
          await preview({ storeId }, 400);
          await preview({ ...competence, month: '2026-13' }, 400);
          await preview({ ...competence, lineIds: ['participacao'] }, 400);
          await confirm({ ...competence, storeId: -1 }, 400);
          await list({ initialMonth: '2026-10', finalMonth: '2026-09', storeIds: storeId }, 400);
          await list({ initialMonth: '2026-09', finalMonth: '2026-10', storeIds: 'invalid' }, 400);
          await reverse({ ...competence, storeId: missingStoreId }, 400);
          assert.equal(operationalRequests.length, 0);
        });

        await t.test('status distinguishes legacy rows, explicit status and absence, and permits estorno of legacy months', async () => {
          const response = await list({
            initialMonth: '2026-09-19', finalMonth: '2026-10-28',
            storeIds: [legacyStoreId, missingStoreId, legacyStoreId].join(','),
          });
          assert.deepEqual(response.map(row => [row.storeId, row.storeName, row.month, row.status, row.source]), [
            [legacyStoreId, 'Synthetic legacy', '2026-09-01', 'CONSOLIDATED', 'INFERRED_FROM_MONTHLY_RESULT'],
            [legacyStoreId, 'Synthetic legacy', '2026-10-01', 'NOT_CONSOLIDATED', 'EXPLICIT_STATUS'],
            [missingStoreId, 'Loja ' + missingStoreId, '2026-09-01', 'NOT_CONSOLIDATED', 'NONE'],
            [missingStoreId, 'Loja ' + missingStoreId, '2026-10-01', 'NOT_CONSOLIDATED', 'NONE'],
          ]);
          await reverse({ ...legacyCompetence, month: '2026-10' }, 400);
          await reverse(competence, 400);
          const before = await rows(legacyStoreId);
          const reversed = await reverse({ ...legacyCompetence, notes: '  Synthetic legacy reversal  ' });
          assert.equal(reversed.status, 'REVERSED');
          assert.equal(reversed.isConsolidated, false);
          assert.equal(reversed.notes, 'Synthetic legacy reversal');
          assert.equal(reversed.consolidatedAt, null);
          assert.equal(reversed.reversedByUserId, system.users.operator.id);
          assert.equal(reversed.monthlyResultRowsPreserved, 1);
          assert.equal(reversed.monthlyResultRowsDeleted, 0);
          assert.deepEqual(await reverse({ ...legacyCompetence, notes: 'Ignored on retry' }), reversed);
          assert.deepEqual(await rows(legacyStoreId), before);
        });

        await t.test('fiscal coverage rejects both operations and reports separate missing and unfinished days', async () => {
          for (const send of [preview, confirm]) {
            const rejected = await send(competence, 400);
            assert.deepEqual(rejected.fiscalIntegration, {
              status: 'ERROR', missingDates: ['2026-10-09'], notFinalizedDates: ['2026-10-10'],
            });
            assert.equal(typeof rejected.message, 'string');
          }
          assert.equal(operationalRequests.length, 0);
          assert.deepEqual(await rows(), []);
          assert.deepEqual(await statusRows(), []);
          await erp.client.query(`
            INSERT INTO contabilidade.integracao VALUES ('2026-10-09', true);
            UPDATE contabilidade.integracao SET fiscal = true WHERE data = '2026-10-10';
          `);
        });

        await t.test('simulation is read-only and a blocked line prevents even a confirmation with a line filter', async () => {
          const simulated = await preview({ ...competence, month: '2026-10-19', lineIds: ' recCom, recCom ' });
          assert.equal(simulated.month, '2026-10-01');
          assert.equal(simulated.writesEnabled, false);
          assert.deepEqual(simulated.period, { initialDate: '2026-10-01', finalDate: '2026-10-31' });
          assert.deepEqual(simulated.fiscalIntegration, { status: 'OK', missingDates: [], notFinalizedDates: [] });
          assert.deepEqual(operationalRequests.at(-1), { storeId: [storeId], ...simulated.period });
          assert.deepEqual(simulated.lines.map(line => [line.lineId, line.pdtConnectTotal, line.vrMasterTotal]), [['recCom', 100, 150]]);
          await prisma.dailyResultLineConfig.update({ where: { lineId: 'custo' }, data: { active: false } });
          try {
            const blocked = await preview({ ...competence, lineIds: ['custo'] });
            assert.match(blocked.lines[0].blockedReason, /configurada ou ativa/);
            assert.match((await confirm({ ...competence, lineIds: ['recCom'] }, 400)).message, /custo/);
          } finally {
            await prisma.dailyResultLineConfig.update({ where: { lineId: 'custo' }, data: { active: true } });
          }
          assert.deepEqual(await rows(), []);
          assert.deepEqual(await statusRows(), []);
        });

        await t.test('confirmation rolls back together, and reconsolidation applies changed account rules after estorno', async () => {
          await fixture.client.query(`
            CREATE FUNCTION reject_monthly_close() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN RAISE EXCEPTION 'synthetic status write failure'; END $$;
            CREATE TRIGGER reject_monthly_close BEFORE INSERT OR UPDATE ON "MonthlyResultConsolidation"
            FOR EACH ROW EXECUTE FUNCTION reject_monthly_close();
          `);
          try {
            await confirm(competence, 500);
            assert.deepEqual(await rows(), []);
            assert.deepEqual(await statusRows(), []);
          } finally {
            await fixture.client.query('DROP TRIGGER reject_monthly_close ON "MonthlyResultConsolidation"');
          }
          const first = await confirm({ ...competence, lineIds: ['recCom'] });
          assert.equal(first.writesEnabled, true);
          assert.equal(first.consolidation.consolidatedByUserId, system.users.operator.id);
          assert.deepEqual(first.monthlyResult, { created: 2, updated: 0, costCenterCount: 2 });
          assert.deepEqual(first.persistedFields, fields);
          assert.equal(first.totals.recCom, 150);
          const persisted = await rows();
          assert.deepEqual(persisted.map(row => [row.costCenterId, row.date.toISOString(), row.recCom]), [
            [centers[0], '2026-10-01T00:00:00.000Z', 90],
            [centers[1], '2026-10-01T00:00:00.000Z', 60],
          ]);
          await prisma.dailyResultLineConfig.update({
            where: { lineId: 'recCom' },
            data: { sourceConfig: { ...sourceConfig('recCom'), vrExcludedAccountIds: [102] } },
          });
          const fresh = await preview({ ...competence, lineIds: ['recCom'] });
          assert.equal(fresh.lines[0].vrMasterTotal, 120);
          assert.match(fresh.lines[0].warnings.join(' '), /102/);
          assert.equal((await current()).status, 'CONSOLIDATED');
          assert.match((await confirm(competence, 400)).message, /Estorne/);
          assert.deepEqual(await rows(), persisted);
          const reversed = await reverse(competence);
          assert.equal(reversed.monthlyResultRowsPreserved, 2);
          assert.equal(reversed.monthlyResultRowsDeleted, 0);
          assert.equal((await current()).status, 'REVERSED');
          assert.deepEqual(await rows(), persisted);
          const reconsolidated = await confirm(competence);
          assert.deepEqual(reconsolidated.monthlyResult, { created: 0, updated: 2, costCenterCount: 2 });
          assert.equal(reconsolidated.totals.recCom, 120);
          assert.deepEqual((await rows()).map(row => [row.id, row.recCom]), [[persisted[0].id, 72], [persisted[1].id, 48]]);
          const finalStatus = await current();
          assert.equal(finalStatus.status, 'CONSOLIDATED');
          assert.equal(finalStatus.reversedAt, null);
          assert.equal(finalStatus.reversedByUserId, null);
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
