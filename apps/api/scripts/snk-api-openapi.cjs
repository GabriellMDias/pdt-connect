const { controllerOpenApi } = require('./controller-openapi.cjs');
const { SnkApiController } = require('../src/snk-api/snk-api.controller');
const { SnkApiService } = require('../src/snk-api/snk-api.service');

async function snkApiOpenApi() {
  return controllerOpenApi({
    controllers: [SnkApiController],
    providers: [SnkApiService],
    description: 'Execução SQL pela integração Sankhya e conversão dos resultados',
  });
}

module.exports = { snkApiOpenApi };
