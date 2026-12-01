const { controllerOpenApi } = require('./controller-openapi.cjs');
const { PermissionsController } = require('../src/config/permissions/permissions.controller');
const { PermissionsService } = require('../src/config/permissions/permissions.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function permissionsOpenApi() {
  return controllerOpenApi({
    controllers: [PermissionsController], providers: [PermissionsService], guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Catálogo ativo e concessões globais/por loja de usuários, com acesso e lote transacional',
  });
}
module.exports = { permissionsOpenApi };
