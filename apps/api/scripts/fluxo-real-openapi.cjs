const { controllerOpenApi } = require('./controller-openapi.cjs');
const { FluxoRealController } = require('../src/financeiro/fluxo-real/fluxo-real.controller');
const { FluxoRealService } = require('../src/financeiro/fluxo-real/fluxo-real.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

function fluxoRealOpenApi() {
  return controllerOpenApi({
    controllers: [FluxoRealController],
    providers: [FluxoRealService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Fluxo de Caixa Real por loja e período',
  });
}

module.exports = { fluxoRealOpenApi };
