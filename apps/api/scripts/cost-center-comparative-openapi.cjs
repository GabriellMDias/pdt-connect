const { controllerOpenApi } = require('./controller-openapi.cjs');
const { CostCenterComparativeController } = require('../src/adm/cost-center-comparative/cost-center-comparative.controller');
const { CostCenterComparativeService } = require('../src/adm/cost-center-comparative/cost-center-comparative.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function costCenterComparativeOpenApi() {
  return controllerOpenApi({
    controllers: [CostCenterComparativeController],
    providers: [CostCenterComparativeService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Comparativo de vendas por centro de custo e departamento da Gestão a Vista',
  });
}

module.exports = { costCenterComparativeOpenApi };
