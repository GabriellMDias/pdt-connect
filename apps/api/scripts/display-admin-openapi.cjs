const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DisplayAdminController } = require('../src/display/display-admin.controller');
const { DisplayService } = require('../src/display/display.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function displayAdminOpenApi() {
  return controllerOpenApi({
    controllers: [DisplayAdminController],
    providers: [DisplayService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Contrato administrativo do PDT Display para cadastro, diagnóstico, configuração, pareamento e exclusão',
  });
}

module.exports = { displayAdminOpenApi };
