const { withFluxoReal } = require('../../apps/api/test/support/fluxo-real-application.cjs');
const { AccountController } = require('../../apps/api/src/config/users/account.controller');
const { PermissionsController } = require('../../apps/api/src/config/permissions/permissions.controller');
const { PermissionsService } = require('../../apps/api/src/config/permissions/permissions.service');
const { StoresController } = require('../../apps/api/src/config/stores/stores.controller');
const { StoresService } = require('../../apps/api/src/config/stores/stores.service');
const { runFluxoRealJourney } = require('../../apps/web/test/fluxo-real-journey.cjs');

withFluxoReal(runFluxoRealJourney, {
  controllers: [AccountController, PermissionsController, StoresController],
  providers: [PermissionsService, StoresService],
}).catch(error => { console.error(error.stack); process.exitCode = 1; });
