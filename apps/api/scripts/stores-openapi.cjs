const { controllerOpenApi } = require('./controller-openapi.cjs');
const { StoresController } = require('../src/config/stores/stores.controller');
const { StoresService } = require('../src/config/stores/stores.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function storesOpenApi() {
  return controllerOpenApi({
    controllers: [StoresController],
    providers: [StoresService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Cadastro de lojas, opções por permissão e importação do VRMaster',
  });
}

module.exports = { storesOpenApi };
