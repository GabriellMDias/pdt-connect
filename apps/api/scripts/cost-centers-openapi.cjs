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
    description: 'Cadastros de centros de custo e tipos de rateio',
  });
  document.paths = {
    '/api/cost-centers': document.paths['/api/cost-centers'],
    '/api/cost-centers/{id}': document.paths['/api/cost-centers/{id}'],
    ...Object.fromEntries([
      '/api/cost-centers/create-cost-center-type',
      '/api/cost-centers/update-cost-center-type/{id}',
      '/api/cost-centers/delete-cost-center-type/{id}',
      '/api/cost-centers/find-all-cost-center-types',
      '/api/cost-centers/find-one-cost-center-type/{id}',
    ].map(route => [route, document.paths[route]])),
  };
  const models = new Set(['CostCenterEntity', 'CostCenterErrorEntity', 'CreateCostCenterDto', 'UpdateCostCenterDto',
    'CostCenterTypeRecordEntity', 'CostCenterTypeEntity', 'CostCenterTypeItemEntity',
    'CreateCostCenterTypeDto', 'UpdateCostCenterTypeDto', 'CostCenterTypeItemDto']);
  document.components.schemas = Object.fromEntries(
    Object.entries(document.components.schemas).filter(([name]) => models.has(name)),
  );
  return document;
}
module.exports = { costCentersOpenApi };
