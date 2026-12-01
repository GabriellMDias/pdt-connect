const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DreController } = require('../src/adm/dre/dre.controller');
const { DreService } = require('../src/adm/dre/dre.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function dreResultsOpenApi() {
  const document = await controllerOpenApi({
    controllers: [DreController],
    providers: [DreService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Consultas agregadas do Resultado Diário por centro de custo',
  });

  const { DreByCostCenterEntity, DreEntity, DailyResultConfigErrorEntity } = document.components.schemas;
  return {
    ...document,
    paths: Object.fromEntries(['consolidated-dre', 'not-consolidated-dre', 'unified'].map(route => {
      const path = '/api/dre/' + route;
      return [path, document.paths[path]];
    })),
    components: {
      ...document.components,
      schemas: { DreByCostCenterEntity, DreEntity, DailyResultConfigErrorEntity },
    },
  };
}

module.exports = { dreResultsOpenApi };
