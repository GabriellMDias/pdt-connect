const { controllerOpenApi } = require('./controller-openapi.cjs');
const { CostCentersController } = require('../src/adm/cost-centers/cost-centers.controller');
const { CostCentersService } = require('../src/adm/cost-centers/cost-centers.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function costCentersOpenApi() {
  return controllerOpenApi({
    controllers: [CostCentersController],
    providers: [CostCentersService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Cadastros de centros de custo, tipos de rateio e importações do VRMaster e do Sankhya',
  });
}
module.exports = { costCentersOpenApi };
