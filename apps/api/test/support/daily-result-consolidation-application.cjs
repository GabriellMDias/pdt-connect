const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { createPostgresFixture, withEnvironment } = require('../../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./authenticated-application.cjs');
const { DailyResultConsolidationController } = require('../../src/adm/dre/daily-result-consolidation/daily-result-consolidation.controller');
const { DailyResultConsolidationService } = require('../../src/adm/dre/daily-result-consolidation/daily-result-consolidation.service');
const { MonthlyResultConsolidationsController } = require('../../src/adm/dre/monthly-result-consolidations/monthly-result-consolidations.controller');
const { MonthlyResultConsolidationsService } = require('../../src/adm/dre/monthly-result-consolidations/monthly-result-consolidations.service');
const { FiscalIntegrationStatusService } = require('../../src/fiscal/integration/fiscal-integration-status.service');
const { DreService } = require('../../src/adm/dre/dre.service');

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
    { id: storeId, cnpj: '00000000007801', storeName: 'Synthetic main', activeStatus: true },
    { id: legacyStoreId, cnpj: '00000000007802', description: 'Synthetic legacy' },
  ] });
  await prisma.costCenter.createMany({ data: centers.map(id => ({ id, description: 'Synthetic center ' + id, activeStatus: true })) });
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
  await client.query(await readFile(path.join(__dirname, 'dre-accounting.sql'), 'utf8'));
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

async function finishFiscalIntegration(erp) {
  await erp.client.query(`
    INSERT INTO contabilidade.integracao VALUES ('2026-10-09', true);
    UPDATE contabilidade.integracao SET fiscal = true WHERE data = '2026-10-10';
  `);
}

async function withDailyResultConsolidationFixture(action, { controllers = [], providers = [], extendSeed } = {}) {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('dre_close');
    await seedErp(erp.client);
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database }, async () => {
      const operationalRequests = [];
      const system = await createAuthenticatedApplication({
        controllers: [DailyResultConsolidationController, MonthlyResultConsolidationsController, ...controllers],
        providers: [
          DailyResultConsolidationService, MonthlyResultConsolidationsService, FiscalIntegrationStatusService,
          { provide: DreService, useValue: { getNotConsolidatedDre: async dto => {
            operationalRequests.push(dto);
            return centers.map((costCenterId, index) => ({ costCenterId, data: values(index === 0 ? 60 : 40) }));
          } } },
          ...providers,
        ],
        seed: async prisma => {
          const seeded = await seed(prisma);
          await extendSeed?.(prisma, seeded);
          return seeded;
        },
      });
      try { await action({ system, fixture, erp, operationalRequests }); }
      finally { await system.close(); }
    });
  } finally {
    await fixture.close();
  }
}

module.exports = {
  withDailyResultConsolidationFixture, finishFiscalIntegration, competence, legacyCompetence,
  storeId, legacyStoreId, missingStoreId, centers, fields, sourceConfig,
};
