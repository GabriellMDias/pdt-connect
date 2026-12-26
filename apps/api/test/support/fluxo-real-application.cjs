const { readFileSync } = require('node:fs');
const { createPostgresFixture, withEnvironment } = require('../../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./authenticated-application.cjs');
const { FluxoRealController } = require('../../src/financeiro/fluxo-real/fluxo-real.controller');
const { FluxoRealService } = require('../../src/financeiro/fluxo-real/fluxo-real.service');

async function seed(prisma) {
  const result = await seedUsers(prisma, ['reader', 'denied', 'global']);
  const permission = require('../../prisma/seed/jsons/permissions.json').find(p => p.code === 'fluxo-real:consultar');
  const { id: permissionId } = await prisma.permission.create({ data: permission });
  for (const id of [1,2,3,4]) {
    await prisma.store.create({ data: { id, storeName: 'Loja 0' + id, activeStatus: id !== 4, cnpj: 'synthetic-' + id } });
  }
  await prisma.userPermission.createMany({ data: [
    { permissionId, userId: result.users.reader.id, storeId: 1 },
    { permissionId, userId: result.users.global.id, storeId: null },
  ] });
  return result;
}

async function withFluxoReal(action, { controllers = [], providers = [] } = {}) {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('fluxo_real');
    await erp.client.query(readFileSync(require.resolve('./fluxo-real.sql'), 'utf8'));
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database }, async () => {
      const system = await createAuthenticatedApplication({
        controllers: [FluxoRealController, ...controllers],
        providers: [FluxoRealService, ...providers],
        seed,
      });
      try { await action(system, erp.client); }
      finally { await system.close(); }
    });
  } finally { await fixture.close(); }
}

module.exports = { withFluxoReal };
