const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');

require('reflect-metadata');
require('ts-node').register({ project: resolve(__dirname, '../tsconfig.json'), transpileOnly: true });
const { Test } = require('@nestjs/testing');
const { SwaggerModule } = require('@nestjs/swagger');
const { AppController } = require('../src/app.controller');
const { AppService } = require('../src/app.service');
const { BackupCoordinationModule } = require('../src/backup/backup-coordination.module');
const { BackupCoordinationService } = require('../src/backup/backup-coordination.service');
const { PrismaModule } = require('../src/db/prisma/prisma.module');
const { PrismaService } = require('../src/db/prisma/prisma.service');
const { configureHttp, swaggerConfiguration } = require('../src/http/configure-http');
const { responseContract } = require('./support/openapi-contract.cjs');

test('API health probes remain independent of backup and fail safely on database loss', { timeout: 120_000 }, async (t) => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment({ DATABASE_URL: fixture.runtimeUrl }, async () => {
      const module = await Test.createTestingModule({
        imports: [PrismaModule, BackupCoordinationModule],
        controllers: [AppController],
        providers: [AppService],
      }).compile();
      const app = module.createNestApplication({ logger: false });
      const prisma = app.get(PrismaService);
      try {
        configureHttp(app);
        await app.init();
        const validateResponse = responseContract(SwaggerModule.createDocument(app, swaggerConfiguration()));
        const http = request(app.getHttpServer());
        const probe = async (name, status) => {
          const path = `/api/health/${name}`;
          const response = await http.get(path).timeout({ deadline: 2000 })
            .expect(status).expect('Cache-Control', 'no-store');
          validateResponse('get', path, response);
          assert.deepEqual(response.body, { status: status === 200 ? 'ok' : 'unavailable' });
        };

        await t.test('live and ready return minimal responses during exclusive backup', async () => {
          const maintenance = app.get(BackupCoordinationService);
          await maintenance.withExclusive(async () => {
            await assert.rejects(maintenance.withShared(async () => {}), /Backup em preparação/);
            await probe('live', 200);
            await probe('ready', 200);
          });
        });

        await t.test('losing both pools leaves live available and readiness recovers with the database', async () => {
          await fixture.client.query('ALTER ROLE pdt_runtime NOLOGIN');
          try {
            const { rows } = await fixture.client.query(`
              SELECT application_name, pg_terminate_backend(pid, 5000) AS terminated FROM pg_stat_activity
              WHERE datname = current_database() AND usename = 'pdt_runtime'
            `);
            assert.ok(rows.some((row) => row.application_name === 'pdt-backup-coordination' && row.terminated));
            assert.ok(rows.some((row) => row.application_name !== 'pdt-backup-coordination' && row.terminated));
            await probe('live', 200);
            await probe('ready', 503);
          } finally {
            await fixture.client.query('ALTER ROLE pdt_runtime LOGIN');
          }
          await probe('ready', 200);
          assert.equal(await app.get(BackupCoordinationService).withShared(async () => 'reconnected'), 'reconnected');
        });

        await t.test('readiness bounds HTTP wait and keeps one query in flight', async (scenario) => {
          const stalled = Promise.withResolvers();
          const query = scenario.mock.fn(() => stalled.promise);
          const module = await Test.createTestingModule({
            controllers: [AppController],
            providers: [{ provide: AppService, useValue: new AppService({ $queryRaw: query }) }],
          }).compile();
          const stalledApp = module.createNestApplication({ logger: false });
          configureHttp(stalledApp);
          try {
            await stalledApp.init();
            const stalledHttp = request(stalledApp.getHttpServer());
            const ready = () => stalledHttp.get('/api/health/ready').timeout({ deadline: 2000 })
              .expect(503, { status: 'unavailable' });
            await Promise.all([ready(), ready(), stalledHttp.get('/api/health/live').expect(200, { status: 'ok' })]);
            await ready();
            assert.equal(query.mock.callCount(), 1);
            stalled.resolve();
            await stalled.promise;
            await stalledHttp.get('/api/health/ready').timeout({ deadline: 2000 }).expect(200, { status: 'ok' });
            assert.equal(query.mock.callCount(), 2);
          } finally {
            stalled.resolve();
            await stalledApp.close();
          }
        });
      } finally {
        try { await app.close(); }
        finally { await prisma.$disconnect(); }
      }
    });
  } finally {
    await fixture.close();
  }
});
