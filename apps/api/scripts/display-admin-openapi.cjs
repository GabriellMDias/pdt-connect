const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DisplayAdminController } = require('../src/display/display-admin.controller');
const { DisplayService } = require('../src/display/display.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function displayAdminOpenApi() {
  const document = await controllerOpenApi({
    controllers: [DisplayAdminController],
    providers: [DisplayService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Consulta administrativa de conexão e diagnóstico do PDT Display',
  });
  document.paths = {
    '/api/displays': { get: document.paths['/api/displays'].get },
    '/api/displays/{id}': { get: document.paths['/api/displays/{id}'].get },
  };
  const schemas = document.components.schemas;
  document.components.schemas = {
    DisplayConfigurationEntity: schemas.DisplayConfigurationEntity,
    DisplayConfigurationStoreEntity: schemas.DisplayConfigurationStoreEntity,
    DisplayPairingErrorEntity: schemas.DisplayPairingErrorEntity,
  };
  return document;
}

module.exports = { displayAdminOpenApi };
