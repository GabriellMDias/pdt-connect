// Reflection only: never initialize AppModule, providers, hooks or network listeners.
const path = require('node:path');
require('reflect-metadata');
require('ts-node').register({ project: path.resolve(__dirname, '../tsconfig.json'), transpileOnly: true });
require('tsconfig-paths').register({ baseUrl: path.resolve(__dirname, '..'), paths: { 'src/*': ['src/*'] } });
const { Test } = require('@nestjs/testing');
const { SwaggerModule } = require('@nestjs/swagger');
const { configureHttp, swaggerConfiguration } = require('../src/http/configure-http');

async function controllerOpenApi({ controllers, providers, guards = [], description }) {
  const builder = Test.createTestingModule({
    controllers,
    providers: providers.map((provide) => ({ provide, useValue: Object.freeze({}) })),
  });
  for (const guard of guards) builder.overrideGuard(guard).useValue(Object.freeze({}));
  const module = await builder.compile();
  const app = module.createNestApplication({ logger: false });
  try {
    configureHttp(app);
    const document = SwaggerModule.createDocument(app, swaggerConfiguration());
    document.info.description += ` — contrato parcial: ${description}.`;
    return document;
  } finally { await app.close(); }
}
module.exports = { controllerOpenApi };
