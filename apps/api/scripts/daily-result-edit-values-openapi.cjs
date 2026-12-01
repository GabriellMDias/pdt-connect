const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DailyResultEditValuesController } = require('../src/adm/dre/daily-result-edit-values/daily-result-edit-values.controller');
const { DailyResultEditValuesService } = require('../src/adm/dre/daily-result-edit-values/daily-result-edit-values.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

function dailyResultEditValuesOpenApi() {
  return controllerOpenApi({
    controllers: [DailyResultEditValuesController],
    providers: [DailyResultEditValuesService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Consulta e gravação dos ajustes manuais do Resultado Diário',
  });
}

module.exports = { dailyResultEditValuesOpenApi };
