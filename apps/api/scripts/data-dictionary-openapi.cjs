// Real Nest/Swagger metadata only. No AppModule, hooks, ports, .env or live providers.
const path = require('node:path');
require('reflect-metadata');
require('ts-node').register({ project: path.resolve(__dirname, '../tsconfig.json'), transpileOnly: true });
require('tsconfig-paths').register({ baseUrl: path.resolve(__dirname, '..'), paths: { 'src/*': ['src/*'] } });
const { Test } = require('@nestjs/testing');
const { SwaggerModule } = require('@nestjs/swagger');
const { DataDictionaryController } = require('../src/data-dictionary/data-dictionary.controller');
const { DataDictionaryService } = require('../src/data-dictionary/data-dictionary.service');
const { DataDictionaryIntrospectionService } = require('../src/data-dictionary/data-dictionary-introspection.service');
const { PrismaDictionarySyncService } = require('../src/data-dictionary/prisma-dictionary-sync.service');
const { PrismaService } = require('../src/db/prisma/prisma.service');
const { configureHttp, swaggerConfiguration } = require('../src/http/configure-http');

async function dictionaryOpenApi() {
  const module = await Test.createTestingModule({
    controllers: [DataDictionaryController],
    providers: [DataDictionaryService, DataDictionaryIntrospectionService, PrismaDictionarySyncService, PrismaService]
      .map((provide) => ({ provide, useValue: Object.freeze({}) })),
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    configureHttp(app);
    const document = SwaggerModule.createDocument(app, swaggerConfiguration());
    document.info.description += ' — contrato parcial: Dicionário de Dados.';
    return document;
  } finally { await app.close(); }
}
module.exports = { dictionaryOpenApi };
if (require.main === module) dictionaryOpenApi().then((doc) => process.stdout.write(JSON.stringify(doc, null, 2)+'\n')).catch((e) => { console.error(e.message); process.exitCode = 1; });
