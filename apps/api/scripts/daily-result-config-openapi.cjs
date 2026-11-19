const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DailyResultConfigController } = require('../src/adm/dre/daily-result-config/daily-result-config.controller');
const { DailyResultConfigService } = require('../src/adm/dre/daily-result-config/daily-result-config.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

function dailyResultConfigOpenApi() {
  return controllerOpenApi({
    controllers: [DailyResultConfigController],
    providers: [DailyResultConfigService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Cadastro de linhas do Resultado Diário e consulta de opções da DRE VRMaster',
  });
}

module.exports = { dailyResultConfigOpenApi };
