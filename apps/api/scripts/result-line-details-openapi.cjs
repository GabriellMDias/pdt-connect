const { controllerOpenApi } = require('./controller-openapi.cjs');
const { ResultLinesController } = require('../src/adm/dre/result-lines/result-lines.controller');
const { ResultLinesService } = require('../src/adm/dre/result-lines/result-lines.service');
const { JwtAuthGuard } = require('../src/auth/guards/jwt-auth.guard');
const { PermissionsGuard } = require('../src/auth/guards/permissions.guard');

function resultLineDetailsOpenApi() {
  return controllerOpenApi({
    controllers: [ResultLinesController],
    providers: [ResultLinesService],
    guards: [JwtAuthGuard, PermissionsGuard],
    description: 'Detalhamento contábil e operacional das linhas do Resultado Diário',
  });
}

module.exports = { resultLineDetailsOpenApi };
