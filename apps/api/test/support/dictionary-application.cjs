const { createAuthenticatedApplication, seedUsers, fixtureEnvironment: authenticationEnvironment } = require('./authenticated-application.cjs');
const { DataDictionaryController } = require('../../src/data-dictionary/data-dictionary.controller');
const { DataDictionaryService } = require('../../src/data-dictionary/data-dictionary.service');
const { DataDictionaryRelationsService } = require('../../src/data-dictionary/data-dictionary-relations.service');
const { DataDictionaryIntrospectionService } = require('../../src/data-dictionary/data-dictionary-introspection.service');
const { PrismaDictionarySyncService } = require('../../src/data-dictionary/prisma-dictionary-sync.service');
const { PdtConnectDataSourceAdapter } = require('../../src/report-data-sources/pdt-connect-data-source.adapter');
const { VrMasterDataSourceAdapter } = require('../../src/report-data-sources/vrmaster-data-source.adapter');
const { ReportDataSourceRegistry } = require('../../src/report-data-sources/report-data-source.registry');

async function createDictionaryApplication() {
  return createAuthenticatedApplication({
    controllers: [DataDictionaryController],
    providers: [DataDictionaryService,
      DataDictionaryRelationsService, DataDictionaryIntrospectionService, PrismaDictionarySyncService,
      PdtConnectDataSourceAdapter, VrMasterDataSourceAdapter, ReportDataSourceRegistry],
    async seed(prisma) {
      const seeded = await seedUsers(prisma, ['writer', 'reader', 'denied', 'inactive']);
      for (const [role, code] of [['writer', 'data-dictionary:manter'], ['reader', 'data-dictionary:consultar']]) {
        const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
        await prisma.userPermission.create({ data: { userId: seeded.users[role].id, permissionId: permission.id } });
      }
      return seeded;
    },
  });
}

function fixtureEnvironment(fixture) {
  return {
    ...authenticationEnvironment(fixture), REPORT_PDT_CONNECT_DATABASE_URL: fixture.catalogUrl,
    REPORT_VRMASTER_DATABASE_URL: fixture.catalogUrl, DATA_DICTIONARY_PDT_CONNECT_SCHEMAS: 'public',
    DATA_DICTIONARY_VRMASTER_SCHEMAS: 'fixture', REPORT_REQUIRE_READ_ONLY_DB_ROLE: 'true',
  };
}

async function seedCatalog(fixture) {
  await fixture.client.query(`CREATE SCHEMA fixture;
    CREATE TABLE fixture.parent (tenant_id INTEGER NOT NULL, id INTEGER NOT NULL, title TEXT, PRIMARY KEY(tenant_id,id));
    CREATE TABLE fixture.child (id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, parent_id INTEGER NOT NULL, title TEXT, password TEXT,
      CONSTRAINT fixture_parent_fk FOREIGN KEY(tenant_id,parent_id) REFERENCES fixture.parent(tenant_id,id));
    GRANT USAGE ON SCHEMA fixture TO pdt_catalog;
    GRANT SELECT ON ALL TABLES IN SCHEMA fixture TO pdt_catalog;
    INSERT INTO fixture.parent VALUES (1,1,'Synthetic parent');
    INSERT INTO fixture.child VALUES (1,1,1,'Synthetic child','synthetic-never-exposed');`);
}
module.exports = { createDictionaryApplication, fixtureEnvironment, seedCatalog };
