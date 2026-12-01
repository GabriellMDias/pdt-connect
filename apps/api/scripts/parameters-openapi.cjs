const { controllerOpenApi } = require('./controller-openapi.cjs');
const { ParametersController } = require('../src/config/parameters/parameters.controller');
const { ParametersService } = require('../src/config/parameters/parameters.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

async function parametersOpenApi() {
  return controllerOpenApi({
    controllers: [ParametersController], providers: [ParametersService], guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Parâmetros globais/por loja, tipos efetivos, fallback e mascaramento dos segredos reconhecidos',
  });
}
module.exports = { parametersOpenApi };
