const path = require('node:path');
require('reflect-metadata');
require('ts-node').register({ project: path.resolve(__dirname, '../../tsconfig.json'), transpileOnly: true });
require('tsconfig-paths').register({ baseUrl: path.resolve(__dirname, '../..'), paths: { 'src/*': ['src/*'] } });
const { Test } = require('@nestjs/testing');
const { PassportModule } = require('@nestjs/passport');
const { JwtModule } = require('@nestjs/jwt');
const { ConfigService } = require('@nestjs/config');
const { HttpAdapterHost } = require('@nestjs/core');
const { PrismaService } = require('../../src/db/prisma/prisma.service');
const { PgService } = require('../../src/db/pg/pg.service');
const { AuthController } = require('../../src/auth/auth.controller');
const { AuthService } = require('../../src/auth/auth.service');
const { JwtStrategy } = require('../../src/auth/strategy/jwt.strategy');
const { UsersService } = require('../../src/config/users/users.service');
const { DataDictionaryController } = require('../../src/data-dictionary/data-dictionary.controller');
const { DataDictionaryService } = require('../../src/data-dictionary/data-dictionary.service');
const { DataDictionaryRelationsService } = require('../../src/data-dictionary/data-dictionary-relations.service');
const { DataDictionaryIntrospectionService } = require('../../src/data-dictionary/data-dictionary-introspection.service');
const { PrismaDictionarySyncService } = require('../../src/data-dictionary/prisma-dictionary-sync.service');
const { PdtConnectDataSourceAdapter } = require('../../src/report-data-sources/pdt-connect-data-source.adapter');
const { VrMasterDataSourceAdapter } = require('../../src/report-data-sources/vrmaster-data-source.adapter');
const { ReportDataSourceRegistry } = require('../../src/report-data-sources/report-data-source.registry');
const { configureHttp } = require('../../src/http/configure-http');
const { PrismaClientExceptionFilter } = require('../../src/db/prisma-client-exception/prisma-client-exception.filter');
const bcrypt = require('bcrypt');

async function createDictionaryApplication() {
  const module = await Test.createTestingModule({
    imports: [PassportModule, JwtModule.register({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: '5m' } })],
    controllers: [AuthController, DataDictionaryController],
    providers: [PrismaService, PgService, AuthService, UsersService, JwtStrategy, DataDictionaryService,
      DataDictionaryRelationsService, DataDictionaryIntrospectionService, PrismaDictionarySyncService,
      PdtConnectDataSourceAdapter, VrMasterDataSourceAdapter, ReportDataSourceRegistry,
      { provide: ConfigService, useValue: new ConfigService({ JWT_SECRET: process.env.JWT_SECRET }) }],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  const prisma = app.get(PrismaService);
  try {
    configureHttp(app);
    app.useGlobalFilters(new PrismaClientExceptionFilter(app.get(HttpAdapterHost).httpAdapter));
    const password = 'fixture-password-only';
    const hash = await bcrypt.hash(password, 4);
    const users = {};
    for (const [index, role] of ['writer', 'reader', 'denied', 'inactive'].entries()) {
      users[role] = await prisma.user.create({ data: { id: 1001+index, name: `Fixture ${role}`, email: `${role}@example.invalid`, password: hash, codigoUsuarioVrMaster: 1001+index, activeStatus: role !== 'inactive' } });
    }
    for (const [role, code] of [['writer', 'data-dictionary:manter'], ['reader', 'data-dictionary:consultar']]) {
      const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
      await prisma.userPermission.create({ data: { userId: users[role].id, permissionId: permission.id } });
    }
    await app.init(); // Real sync hook, restricted to this fixture database.
    return { app, prisma, users, password, async close() { try { await app.close(); } finally { await prisma.$disconnect(); } } };
  } catch (error) { try { await app.close(); } finally { await prisma.$disconnect(); } throw error; }
}

function fixtureEnvironment(fixture) {
  const parsed = new URL(fixture.catalogUrl);
  return {
    DATABASE_URL: fixture.runtimeUrl, REPORT_PDT_CONNECT_DATABASE_URL: fixture.catalogUrl,
    REPORT_VRMASTER_DATABASE_URL: fixture.catalogUrl, DATA_DICTIONARY_PDT_CONNECT_SCHEMAS: 'public',
    DATA_DICTIONARY_VRMASTER_SCHEMAS: 'fixture', REPORT_REQUIRE_READ_ONLY_DB_ROLE: 'true',
    JWT_SECRET: 'disposable-test-jwt-secret-only', NODE_ENV: 'test',
    PG_DATABASE_HOST: '127.0.0.1', PG_DATABASE_PORT: parsed.port, PG_DATABASE_USER: 'pdt_catalog',
    PG_DATABASE_PASSWORD: decodeURIComponent(parsed.password), PG_DATABASE_DATABASE: parsed.pathname.slice(1), PG_TZ: 'UTC',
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
