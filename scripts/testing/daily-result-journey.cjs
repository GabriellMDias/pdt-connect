const {
  withDailyResultConsolidationFixture,
  finishFiscalIntegration,
  competence,
  centers,
} = require('../../apps/api/test/support/daily-result-consolidation-application.cjs');
const { AccountController } = require('../../apps/api/src/config/users/account.controller');
const { PermissionsController } = require('../../apps/api/src/config/permissions/permissions.controller');
const { PermissionsService } = require('../../apps/api/src/config/permissions/permissions.service');
const { StoresController } = require('../../apps/api/src/config/stores/stores.controller');
const { StoresService } = require('../../apps/api/src/config/stores/stores.service');
const { CostCentersController } = require('../../apps/api/src/adm/cost-centers/cost-centers.controller');
const { CostCentersService } = require('../../apps/api/src/adm/cost-centers/cost-centers.service');
const { SnkApiService } = require('../../apps/api/src/snk-api/snk-api.service');
const { NotificationsService } = require('../../apps/api/src/notifications/notifications.service');
const { DailyResultConfigController } = require('../../apps/api/src/adm/dre/daily-result-config/daily-result-config.controller');
const { DailyResultConfigService } = require('../../apps/api/src/adm/dre/daily-result-config/daily-result-config.service');
const { runDailyResultJourney } = require('../../apps/web/test/daily-result-journey.cjs');

async function grantBrowserReads(prisma, { users }) {
  for (const code of ['dre:consultar', 'dre:configurar-dre']) {
    const permission = await prisma.permission.upsert({
      where: { code },
      update: { active: true },
      create: { code, label: 'Synthetic ' + code },
    });
    await prisma.userPermission.create({
      data: { userId: users.operator.id, permissionId: permission.id },
    });
  }
}

async function main() {
  await withDailyResultConsolidationFixture(({ system, erp }) => runDailyResultJourney({
    ...system, competence, centers,
    completeFiscalIntegration: () => finishFiscalIntegration(erp),
  }), {
    controllers: [AccountController, PermissionsController, StoresController, CostCentersController, DailyResultConfigController],
    providers: [
      PermissionsService, StoresService, CostCentersService, DailyResultConfigService,
      { provide: SnkApiService, useValue: Object.freeze({}) },
      { provide: NotificationsService, useValue: Object.freeze({}) },
    ],
    extendSeed: grantBrowserReads,
  });
}

main().catch(error => { console.error(error.stack); process.exitCode = 1; });
