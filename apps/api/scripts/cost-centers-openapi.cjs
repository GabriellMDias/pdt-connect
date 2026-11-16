const { controllerOpenApi } = require('./controller-openapi.cjs');
const { CostCentersController } = require('../src/adm/cost-centers/cost-centers.controller');
const { CostCentersService } = require('../src/adm/cost-centers/cost-centers.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function costCentersOpenApi() {
  const document = await controllerOpenApi({
    controllers: [CostCentersController],
    providers: [CostCentersService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'CRUD de centros de custo no banco próprio',
  });
  document.paths = {
    '/api/cost-centers': document.paths['/api/cost-centers'],
    '/api/cost-centers/{id}': document.paths['/api/cost-centers/{id}'],
  };
  const models = new Set(['CostCenterEntity', 'CostCenterErrorEntity', 'CreateCostCenterDto', 'UpdateCostCenterDto']);
  document.components.schemas = Object.fromEntries(
    Object.entries(document.components.schemas).filter(([name]) => models.has(name)),
  );
  return document;
}
module.exports = { costCentersOpenApi };
