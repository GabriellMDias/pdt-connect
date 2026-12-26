const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createPostgresFixture, withEnvironment } = require('../../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./authenticated-application.cjs');
const { CostCentersController } = require('../../src/adm/cost-centers/cost-centers.controller');
const { CostCentersService } = require('../../src/adm/cost-centers/cost-centers.service');
const { PgService } = require('../../src/db/pg/pg.service');
const { PdtConnectBootstrapService } = require('../../src/db/pg/pdtconnect.bootstrap.service');
const { SnkApiService } = require('../../src/snk-api/snk-api.service');
const { NotificationsController } = require('../../src/notifications/notifications.controller');
const { NotificationsService } = require('../../src/notifications/notifications.service');
const { ParametersService } = require('../../src/config/parameters/parameters.service');
const { EmailService } = require('../../src/email/email.service');

async function seed(prisma) {
  const roles = ['reader', 'creator', 'editor', 'deleter', 'full', 'denied', 'inactive'];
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
}

// Fail only at commit, after both the notification and its recipients have been written.
async function rejectNotificationCommits(client) {
  await client.query(`
    CREATE FUNCTION reject_manual_notice() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'Synthetic rejected notification'; END $$;
    CREATE CONSTRAINT TRIGGER reject_manual_notice AFTER INSERT ON "Notification"
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reject_manual_notice();
  `);
  return () => client.query('DROP TRIGGER reject_manual_notice ON "Notification"; DROP FUNCTION reject_manual_notice()');
}

async function withCostCenterTypesFixture(action, { controllers = [], providers = [] } = {}) {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('allocation');
    await erp.client.query(readFileSync(require.resolve('./cost-center-allocation.sql'), 'utf8'));
    // A snapshot taken by the lock query would miss the other writer's commit.
    await erp.client.query(`ALTER DATABASE "${erp.database}" SET default_transaction_isolation = 'repeatable read'`);
    const erpEnvironment = { ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database };
    const bootstrapErp = () => withEnvironment({
      ...erpEnvironment, PG_DATABASE_USER: 'postgres', PDTCONNECT_BOOTSTRAP: 'true',
    }, async () => {
      const admin = new PgService();
      try {
        await admin.onModuleInit();
        await new PdtConnectBootstrapService(admin).onApplicationBootstrap();
      } finally {
        await admin.onModuleDestroy();
      }
    });
    await bootstrapErp();
    await erp.client.query(`
      GRANT USAGE ON SCHEMA pdtconnect TO pdt_runtime;
      GRANT SELECT, INSERT, UPDATE (pdt_started_at, pdt_type_id) ON pdtconnect.manual_cost_center_type_receipts TO pdt_runtime;
    `);
    await withEnvironment({ ...erpEnvironment, PG_DATABASE_USER: 'pdt_runtime' }, async () => {
      const excludedCalls = [];
      const excluded = name => () => { excludedCalls.push(name); throw new Error('External operation outside the allocation contract'); };
      const system = await createAuthenticatedApplication({
        controllers: [CostCentersController, NotificationsController, ...controllers],
        providers: [CostCentersService, NotificationsService,
          { provide: SnkApiService, useValue: { executeQueryTyped: excluded('Sankhya') } },
          { provide: ParametersService, useValue: { getRawEffectiveByCode: async () => ({ value: false }) } },
          { provide: EmailService, useValue: { sendMail: excluded('email') } },
          ...providers],
        seed,
      });
      try {
        await action({ system, fixture, erp, bootstrapErp });
        const { rows: heldLocks } = await erp.client.query(`
          SELECT l.pid FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
          WHERE a.datname = current_database() AND a.usename = 'pdt_runtime' AND l.locktype = 'advisory'
        `);
        assert.deepEqual(heldLocks, []);
        assert.deepEqual(excludedCalls, []);
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
}

module.exports = { withCostCenterTypesFixture, rejectNotificationCommits };
