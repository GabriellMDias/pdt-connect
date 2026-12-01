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
const { configureHttp } = require('../../src/http/configure-http');
const { PrismaClientExceptionFilter } = require('../../src/db/prisma-client-exception/prisma-client-exception.filter');
const bcrypt = require('bcrypt');

async function createAuthenticatedApplication({ controllers, providers, seed, imports = [] }) {
  const module = await Test.createTestingModule({
    imports: [PassportModule, JwtModule.register({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: '5m' } }), ...imports],
    controllers: [AuthController, ...controllers],
    providers: [PrismaService, PgService, AuthService, UsersService, JwtStrategy, ...providers,
      { provide: ConfigService, useValue: new ConfigService({ JWT_SECRET: process.env.JWT_SECRET }) }],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  const prisma = app.get(PrismaService);
  try {
    configureHttp(app);
    app.useGlobalFilters(new PrismaClientExceptionFilter(app.get(HttpAdapterHost).httpAdapter));
    const seeded = await seed(prisma);
    await app.init(); // Only the explicitly supplied domain's hooks, in the fixture database.
    return { ...seeded, app, prisma, async close() { try { await app.close(); } finally { await prisma.$disconnect(); } } };
  } catch (error) { try { await app.close(); } finally { await prisma.$disconnect(); } throw error; }
}

async function seedUsers(prisma, roles) {
  const password = 'fixture-password-only';
  const hash = await bcrypt.hash(password, 4);
  const users = {};
  for (const [index, role] of roles.entries()) {
    users[role] = await prisma.user.create({ data: { id: 1001+index, name: `Fixture ${role}`, email: `${role}@example.invalid`, password: hash, codigoUsuarioVrMaster: 1001+index, activeStatus: role !== 'inactive' } });
  }
  return { users, password };
}

function fixtureEnvironment(fixture) {
  const parsed = new URL(fixture.catalogUrl);
  return {
    DATABASE_URL: fixture.runtimeUrl, JWT_SECRET: 'disposable-test-jwt-secret-only', NODE_ENV: 'test',
    PG_DATABASE_HOST: '127.0.0.1', PG_DATABASE_PORT: parsed.port, PG_DATABASE_USER: 'pdt_catalog',
    PG_DATABASE_PASSWORD: decodeURIComponent(parsed.password), PG_DATABASE_DATABASE: parsed.pathname.slice(1), PG_TZ: 'UTC',
  };
}
module.exports = { createAuthenticatedApplication, seedUsers, fixtureEnvironment };
