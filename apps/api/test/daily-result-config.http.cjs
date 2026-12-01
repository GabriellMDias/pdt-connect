const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { dailyResultConfigOpenApi } = require('../scripts/daily-result-config-openapi.cjs');
const { DailyResultConfigController } = require('../src/adm/dre/daily-result-config/daily-result-config.controller');
const { DailyResultConfigService } = require('../src/adm/dre/daily-result-config/daily-result-config.service');
const { DEFAULT_DAILY_RESULT_LINE_CONFIG } = require('../src/adm/dre/daily-result-config/default-daily-result-line-config');
const { PgService } = require('../src/db/pg/pg.service');

const root = '/api/dre/daily-result-config';
const item = root + '/{id}';
const options = root + '/vrmaster-dre-options';
const reset = root + '/seed-default';
const permissionCode = 'dre:configurar-dre';

async function seed(prisma) {
  const seeded = await seedUsers(prisma, ['maintainer', 'denied']);
  const permission = await prisma.permission.upsert({
    where: { code: permissionCode },
    update: { active: true },
    create: { code: permissionCode, label: 'Synthetic DRE configuration', useStorePermission: true },
  });
  await prisma.userPermission.create({
    data: { userId: seeded.users.maintainer.id, permissionId: permission.id },
  });
  return { ...seeded, permission };
}

async function seedErp(erp) {
  await erp.client.query(`
    CREATE SCHEMA contabilidade;
    CREATE TABLE contabilidade.dre (
      id integer PRIMARY KEY, descricao text, tipo integer, titulo boolean, ordem integer, tipototalizacao integer
    );
    CREATE TABLE contabilidade.dreitem (
      id integer PRIMARY KEY, id_dre integer, id_contacontabilfiscal integer, id_dregrupo integer
    );
    CREATE TABLE contacontabilfiscal (id integer PRIMARY KEY, descricao text);
    INSERT INTO contabilidade.dre VALUES
      (5, 'Synthetic group', 2, true, 1, 1),
      (6, 'Synthetic account report', 1, false, 2, 2),
      (7, NULL, NULL, NULL, NULL, NULL);
    INSERT INTO contacontabilfiscal VALUES (201, 'Synthetic account A'), (202, NULL);
    INSERT INTO contabilidade.dreitem VALUES
      (1, 6, 202, NULL), (2, 6, 201, NULL), (3, 6, 202, NULL), (4, 5, NULL, 6);
    REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    GRANT USAGE ON SCHEMA contabilidade, public TO pdt_catalog;
    GRANT SELECT ON ALL TABLES IN SCHEMA contabilidade, public TO pdt_catalog;
  `);
}

test('daily result configuration at the HTTP, startup seed and PostgreSQL boundaries', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('dre_options');
    await seedErp(erp);
    await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database }, async () => {
      const system = await createAuthenticatedApplication({
        controllers: [DailyResultConfigController], providers: [DailyResultConfigService], seed,
      });
      try {
        const { prisma } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await dailyResultConfigOpenApi());
        const login = async (role) => (await http.post('/api/auth/login')
          .send({ email: system.users[role].email, password: system.password }).expect(201)).body.accessToken;
        const [granted, denied] = await Promise.all([login('maintainer'), login('denied')]);
        const call = async (method, route, status, { token = granted, id, query, body } = {}) => {
          const req = http[method](route.replace('{id}', id ?? 1));
          if (token) req.auth(token, { type: 'bearer' });
          if (query) req.query(query);
          if (body !== undefined) req.send(body);
          const result = await req.expect(status);
          validate(method, route, result);
          return result.body;
        };
        const list = includeInactive => call('get', root, 200, { query: { includeInactive } });
        const create = (body, status = 201) => call('post', root, status, { body });
        const edit = (id, body, status = 200) => call('patch', item, status, { id, body });
        const findLine = lineId => prisma.dailyResultLineConfig.findUniqueOrThrow({ where: { lineId } });

        await t.test('all routes require authentication and the active configuration permission', async () => {
          for (const [method, route] of [
            ['get', root], ['get', options], ['post', root], ['post', reset], ['patch', item], ['delete', item],
          ]) {
            await call(method, route, 401, { token: null });
            await call(method, route, 403, { token: denied });
          }
          await prisma.permission.update({ where: { id: system.permission.id }, data: { active: false } });
          try { await call('get', root, 403); }
          finally { await prisma.permission.update({ where: { id: system.permission.id }, data: { active: true } }); }
        });

        await t.test('creation and listing preserve JSON, defaults, stable order and the exact inactive flag', async () => {
          const body = { lineId: 'syntheticGroup', label: '  Synthetic group  ', order: -4, sourceType: 'GROUP' };
          await create({ ...body, label: '   ' }, 400);
          await create({ ...body, order: 1.5 }, 400);
          const first = await create({ ...body, styleConfig: ['synthetic'], ignoredField: true });
          const inactive = await create({ ...body, lineId: 'syntheticInactive', order: -5, active: false });
          const second = await create({ ...body, lineId: 'syntheticTied' });
          assert.equal(first.label, body.label);
          assert.equal(first.format, null);
          assert.equal(first.active, true);
          assert.equal(first.visible, true);
          assert.equal(first.bold, false);
          assert.equal(first.shade, false);
          assert.deepEqual(first.styleConfig, ['synthetic']);
          assert.equal(first.sourceConfig, null);
          assert.equal('ignoredField' in first, false);
          assert.deepEqual((await list('true')).map(line => line.id), [inactive.id, first.id, second.id]);
          for (const flag of [undefined, 'TRUE', '1']) {
            assert.deepEqual((await list(flag)).map(line => line.id), [first.id, second.id]);
          }
          assert.match((await create(body, 400)).message, /already exists/);
          assert.match((await edit(second.id, { lineId: first.lineId }, 400)).message, /already exists/);
        });

        await t.test('source rules reject invalid partial writes and DELETE only disables presentation', async () => {
          const sourceConfig = {
            sourceField: 'recCom',
            vrDreTerms: [{ vrDreId: 6, multiplier: 1 }, { vrDreId: 5, multiplier: -1 }],
            vrExcludedAccountIds: [202, 201, 202],
          };
          const direct = { lineId: 'syntheticDirect', label: 'Synthetic direct', order: 4, sourceType: 'DIRECT_FIELD', format: 'money' };
          await create({ ...direct, sourceConfig: { sourceField: 'recCom' } }, 400);
          await create({ ...direct, sourceConfig: { ...sourceConfig, vrExcludedAccountIds: ['201'] } }, 400);
          await create({ ...direct, sourceType: 'GROUP', sourceConfig }, 400);
          await create({ ...direct, sourceType: 'PARTICIPATION' }, 400);
          await create({ ...direct, sourceType: 'SUM', calculationConfig: { terms: [{ lineKey: 'recCom', multiplier: 2 }] } }, 400);
          const persisted = await create({ ...direct, sourceConfig, styleConfig: 'synthetic' });
          assert.deepEqual(persisted.sourceConfig, sourceConfig);
          await edit(persisted.id, { sourceConfig: { vrExcludedAccountIds: [201] } }, 400);
          assert.deepEqual((await findLine(direct.lineId)).sourceConfig, sourceConfig);
          const updated = await edit(persisted.id, { label: 'Synthetic edited', styleConfig: null });
          assert.equal(updated.styleConfig, null);
          assert.deepEqual(updated.sourceConfig, sourceConfig);
          await edit('invalid', {}, 400);
          await edit(-1, {}, 404);
          await call('delete', item, 404, { id: -1 });
          for (let attempt = 0; attempt < 2; attempt++) {
            const removed = await call('delete', item, 200, { id: persisted.id });
            assert.equal(removed.id, persisted.id);
            assert.equal(removed.active, false);
            assert.equal(removed.visible, false);
            assert.deepEqual(removed.sourceConfig, sourceConfig);
          }
          assert.equal((await findLine(direct.lineId)).active, false);
          assert.equal((await list()).some(line => line.id === persisted.id), false);
        });

        await t.test('the options query is read-only and preserves aggregation, nulls and account ordering', async () => {
          const pg = system.app.get(PgService);
          const privileges = await pg.query(`
            SELECT current_user AS role, current_setting('transaction_read_only') AS read_only,
              has_table_privilege(current_user, 'contabilidade.dre', 'SELECT') AS can_read,
              has_table_privilege(current_user, 'contabilidade.dre', 'INSERT,UPDATE,DELETE') AS can_write
          `);
          assert.deepEqual(privileges.rows[0], { role: 'pdt_catalog', read_only: 'on', can_read: true, can_write: false });
          const result = await call('get', options, 200);
          assert.deepEqual(result.map(dre => dre.id), [5, 6, 7]);
          assert.deepEqual(result.map(dre => [dre.itemCount, dre.accountItemCount, dre.groupItemCount]), [[1, 0, 1], [3, 3, 0], [0, 0, 0]]);
          assert.deepEqual(result.map(dre => [dre.typeLabel, dre.totalizationTypeLabel]), [['Grupo', 'Grupo'], ['Conta', 'Conta'], ['Outro', null]]);
          assert.deepEqual(result[1].accounts, [{ id: 201, description: 'Synthetic account A' }, { id: 202, description: null }]);
          assert.deepEqual(result[2].accounts, []);
          assert.equal(result[2].title, null);
          await erp.client.query('REVOKE SELECT ON contabilidade.dre FROM pdt_catalog');
          try {
            await call('get', options, 500);
            assert.equal((await list()).length, 2);
          } finally {
            await erp.client.query('GRANT SELECT ON contabilidade.dre TO pdt_catalog');
          }
        });

        await t.test('startup preserves settings, while explicit restoration resets only defaults and rolls back on failure', async () => {
          // Import only after DATABASE_URL has been set to the disposable runtime role.
          const startupSeed = require('../prisma/seed/modules/06-daily-result-config').default;
          const seedPrisma = require('../prisma/seed/helpers').prisma;
          try {
            await startupSeed();
            const standard = await findLine('recBruta');
            await edit(standard.id, {
              label: 'Synthetic configured revenue', order: -7, active: false, visible: false,
              styleConfig: { emphasis: 'synthetic' },
              sourceConfig: { ...standard.sourceConfig, vrExcludedAccountIds: [201] },
            });
            const customized = await findLine('recBruta');
            const customOnly = await findLine('syntheticGroup');
            await prisma.dailyResultLineConfig.delete({ where: { lineId: 'participacao' } });
            await startupSeed();
            assert.equal((await findLine('participacao')).active, true);
            assert.deepEqual(await findLine('recBruta'), customized);
            await fixture.client.query(`
              CREATE FUNCTION reject_dre_restore() RETURNS trigger LANGUAGE plpgsql AS $$
              BEGIN
                IF NEW."lineId" = 'devolucao' THEN RAISE EXCEPTION 'synthetic restore failure'; END IF;
                RETURN NEW;
              END $$;
              CREATE TRIGGER reject_dre_restore BEFORE INSERT OR UPDATE ON "DailyResultLineConfig"
              FOR EACH ROW EXECUTE FUNCTION reject_dre_restore();
            `);
            try {
              await call('post', reset, 500);
              assert.deepEqual(await findLine('recBruta'), customized);
            } finally {
              await fixture.client.query('DROP TRIGGER reject_dre_restore ON "DailyResultLineConfig"');
            }
            const realDefaults = await call('post', reset, 201);
            assert.equal(realDefaults.count, DEFAULT_DAILY_RESULT_LINE_CONFIG.length);
            assert.deepEqual(realDefaults.lines.map(line => line.lineId), DEFAULT_DAILY_RESULT_LINE_CONFIG.map(line => line.lineId));
            const restored = await findLine('recBruta');
            assert.equal(restored.id, standard.id);
            for (const field of ['label', 'order', 'sourceConfig', 'styleConfig', 'active', 'visible']) {
              assert.deepEqual(restored[field], standard[field]);
            }
            assert.deepEqual(await findLine('syntheticGroup'), customOnly);
          } finally {
            await seedPrisma.$disconnect();
          }
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
