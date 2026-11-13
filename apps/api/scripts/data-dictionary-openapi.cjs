const { controllerOpenApi } = require('./controller-openapi.cjs');
const { DataDictionaryController } = require('../src/data-dictionary/data-dictionary.controller');
const { DataDictionaryService } = require('../src/data-dictionary/data-dictionary.service');
const { DataDictionaryIntrospectionService } = require('../src/data-dictionary/data-dictionary-introspection.service');
const { PrismaDictionarySyncService } = require('../src/data-dictionary/prisma-dictionary-sync.service');
const { PrismaService } = require('../src/db/prisma/prisma.service');

async function dictionaryOpenApi() {
  return controllerOpenApi({
    controllers: [DataDictionaryController],
    providers: [DataDictionaryService, DataDictionaryIntrospectionService, PrismaDictionarySyncService, PrismaService],
    description: 'Dicionário de Dados',
  });
}
module.exports = { dictionaryOpenApi };
if (require.main === module) dictionaryOpenApi().then((doc) => process.stdout.write(JSON.stringify(doc, null, 2)+'\n')).catch((e) => { console.error(e.message); process.exitCode = 1; });
