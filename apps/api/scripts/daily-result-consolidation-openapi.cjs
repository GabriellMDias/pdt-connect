const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DailyResultConsolidationController } = require('../src/adm/dre/daily-result-consolidation/daily-result-consolidation.controller');
const { DailyResultConsolidationService } = require('../src/adm/dre/daily-result-consolidation/daily-result-consolidation.service');
const { MonthlyResultConsolidationsController } = require('../src/adm/dre/monthly-result-consolidations/monthly-result-consolidations.controller');
const { MonthlyResultConsolidationsService } = require('../src/adm/dre/monthly-result-consolidations/monthly-result-consolidations.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

function dailyResultConsolidationOpenApi() {
  return controllerOpenApi({
    controllers: [DailyResultConsolidationController, MonthlyResultConsolidationsController],
    providers: [DailyResultConsolidationService, MonthlyResultConsolidationsService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Simulação, confirmação, situação e estorno da consolidação do Resultado Diário',
  });
}

module.exports = { dailyResultConsolidationOpenApi };
