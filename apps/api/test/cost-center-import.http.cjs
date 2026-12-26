const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const request = require('supertest');
const { HttpService } = require('@nestjs/axios');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { costCentersOpenApi } = require('../scripts/cost-centers-openapi.cjs');
const { CostCentersController } = require('../src/adm/cost-centers/cost-centers.controller');
const { CostCentersService } = require('../src/adm/cost-centers/cost-centers.service');
const { PgService } = require('../src/db/pg/pg.service');
const { PdtConnectBootstrapService } = require('../src/db/pg/pdtconnect.bootstrap.service');
const { SnkApiService } = require('../src/snk-api/snk-api.service');
const { NotificationsService } = require('../src/notifications/notifications.service');
const { ParametersService } = require('../src/config/parameters/parameters.service');
const { EmailService } = require('../src/email/email.service');
const { startSankhya } = require('./support/sankhya-upstream.cjs');
const { raceVrAllocation } = require('./support/cost-center-concurrency.cjs');
const { waitForBlockedRuntimeTransactions } = require('./support/postgres-locks.cjs');

test('ERP cost center imports preserve real HTTP, authorization and cross-database effects', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('ccimport');
    for (const sql of ['cost-center-allocation.sql', 'cost-center-import.sql']) {
      await erp.client.query(readFileSync(require.resolve('./support/' + sql), 'utf8'));
    }
    const erpEnvironment = { ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database };
    const bootstrapErp = () => withEnvironment({
      ...erpEnvironment, PG_DATABASE_USER: 'postgres', PDTCONNECT_BOOTSTRAP: 'true',
    }, async () => {
      const administration = new PgService();
      try {
        await administration.onModuleInit();
        await new PdtConnectBootstrapService(administration).onApplicationBootstrap();
      } finally {
        await administration.onModuleDestroy();
      }
    });
    await bootstrapErp();
    await erp.client.query(`
      GRANT USAGE ON SCHEMA pdtconnect TO pdt_runtime;
      GRANT SELECT, INSERT ON pdtconnect.sankhya_cost_center_type_receipts TO pdt_runtime;
    `);
    const upstream = await startSankhya({
      metadata: [{ name: 'DESCRCENCUS', order: 2, userType: 'S' }, { name: 'CODCENCUS', order: 1, userType: 'I' }],
      checkSql: sql => assert.match(sql, /FROM TSICUS WHERE CODCENCUSPAI = 201300 AND ATIVO = 'S'/),
    });
    const queryResult = upstream.replies.get(upstream.services.query).body.responseBody;
    try {
      await withEnvironment({ ...erpEnvironment, PG_DATABASE_USER: 'pdt_runtime' }, async () => {
        const system = await createAuthenticatedApplication({
          controllers: [CostCentersController],
          providers: [CostCentersService, SnkApiService, NotificationsService, ParametersService,
            { provide: HttpService, useValue: upstream.http },
            { provide: EmailService, useValue: { sendMail: async () => assert.fail('Email is outside this fixture') } }],
          seed: async prisma => {
            await upstream.seedParameters(prisma);
            await prisma.parameterDefinition.create({ data: {
              code: 'NOTIFICACOES_EMAIL_ATIVADO', description: 'Synthetic email setting', scope: 'GLOBAL', type: 'BOOL',
              values: { create: { tenantKey: 'GLOBAL', value: 'false' } },
            } });
            const result = await seedUsers(prisma, ['editor', 'reader']);
            for (const [role, action] of [['editor', 'editar'], ['reader', 'consultar']]) {
              const permission = await prisma.permission.create({ data: { code: 'cost-center-types:' + action, label: action } });
              await prisma.userPermission.create({ data: { permissionId: permission.id, userId: result.users[role].id } });
            }
            await prisma.user.update({ where: { id: result.users.editor.id }, data: { notifyCostCenterType: true } });
            for (const id of [9201, 9202]) await prisma.store.create({ data: {
              id, cnpj: 'synthetic-' + id, storeName: 'Synthetic store ' + id,
            } });
            await prisma.costCenter.create({ data: { id: 9101, description: 'Original local label', activeStatus: null } });
            return result;
          },
        });
        const { prisma } = system;
        try {
          const http = request(system.app.getHttpServer());
          const validate = responseContract(await costCentersOpenApi());
          const tokens = {};
          for (const [role, user] of Object.entries(system.users)) {
            const login = await http.post('/api/auth/login')
              .send({ email: user.email, password: system.password }).expect(201);
            tokens[role] = login.body.accessToken;
          }
          const centers = 'get-cost-center-vr';
          const types = 'get-cost-center-type-vr';
          const sankhya = 'get-cost-center-snk';
          const call = async (suffix, { role = 'editor', status = 201, body } = {}) => {
            const route = '/api/cost-centers/' + suffix;
            const operation = http.post(route);
            if (role) operation.auth(tokens[role], { type: 'bearer' });
            if (body !== undefined) operation.send(body);
            const response = await operation.expect(status);
            validate('post', route, response);
            return response.body;
          };
          const localType = id => prisma.costCenterType.findUnique({ where: { id_costcentertype_vr: id },
            include: { costCenterTypeItems: { orderBy: { id: 'asc' } } } });
          const erpHeader = async id => (await erp.client.query('SELECT * FROM tipocentrocusto WHERE id = $1', [id])).rows[0];
          const erpItems = async id => (await erp.client.query(`
            SELECT centrocusto1, centrocusto2, centrocusto3, id_loja, percentual FROM centrocustoitem
            WHERE id_centrocusto = $1 ORDER BY centrocusto1, centrocusto2, centrocusto3, id_loja, percentual
          `, [id])).rows;
          const notifications = () => prisma.notification.findMany({
            where: { type: 'cost-center-type.created' }, include: { recipients: true }, orderBy: { id: 'asc' },
          });
          const receipt = async code => (await erp.client.query(`
            SELECT vr_type_id, created_at FROM pdtconnect.sankhya_cost_center_type_receipts WHERE codcencus = $1
          `, [code])).rows[0];

          await t.test('the ERP runtime can read and insert receipts without schema or receipt maintenance privileges', async () => {
            const { rows: [access] } = await system.app.get(PgService).query(`
              SELECT current_user AS role, current_database() AS db,
                has_schema_privilege('pdtconnect', 'CREATE') AS ddl,
                has_table_privilege($1, 'SELECT') AS readable,
                has_table_privilege($1, 'INSERT') AS insertable,
                has_table_privilege($1, 'UPDATE, DELETE, TRUNCATE') AS mutable
            `, ['pdtconnect.sankhya_cost_center_type_receipts']);
            assert.deepEqual(access, {
              role: 'pdt_runtime', db: erp.database, ddl: false, readable: true, insertable: true, mutable: false,
            });
          });

          await t.test('protected imports reject anonymous and consultation-only calls before side effects', async () => {
            for (const route of [types, sankhya]) {
              await call(route, { role: null, status: 401 });
              await call(route, { role: 'reader', status: 403 });
            }
            assert.deepEqual(upstream.calls, []);
            assert.equal(await prisma.costCenterType.count(), 0);
            assert.equal(await erpHeader(101), undefined);
            assert.deepEqual(await notifications(), []);
          });

          await t.test('the legacy anonymous route upserts level-three centers without deleting local-only rows', async () => {
            const local = await prisma.costCenter.create({ data: { id: 9109, description: 'Local only', activeStatus: true } });
            const rows = await call(centers, { role: null, body: { id: 9199 } });
            assert.deepEqual(rows.sort((a, b) => a.id - b.id), [
              { id: 9101, description: 'Synthetic center 9101', activeStatus: true },
              { id: 9102, description: 'Synthetic center 9102', activeStatus: false },
            ]);
            assert.deepEqual(await prisma.costCenter.findMany({ orderBy: { id: 'asc' } }), [...rows, local]);
            assert.equal(await prisma.costCenter.findUnique({ where: { id: 9199 } }), null);
            assert.equal(await prisma.costCenterType.count(), 0);
            assert.deepEqual((await call(centers, { role: null })).sort((a, b) => a.id - b.id), rows);
            await erp.client.query('REVOKE SELECT ON centrocusto FROM pdt_runtime');
            try {
              assert.equal((await call(centers, { role: null, status: 500 })).message, 'Failed to cost centers');
              assert.deepEqual(await prisma.costCenter.findMany({ orderBy: { id: 'asc' } }), [...rows, local]);
            } finally {
              await erp.client.query('GRANT SELECT ON centrocusto TO pdt_runtime');
            }
          });

          await t.test('VRMaster types return grouped rows and merge items without deleting local-only configuration', async () => {
            const rows = await call(types);
            assert.deepEqual(rows.map(row => row.id_costcentertype_vr), [21, 90]);
            assert.deepEqual(rows.find(row => row.id_costcentertype_vr === 90).items.sort((a, b) => a.costCenterId - b.costCenterId), [
              { costCenterId: 9101, storeId: 9201, percentage: 37.5 },
              { costCenterId: 9102, storeId: null, percentage: null },
            ]);
            const original = await localType(90);
            const firstItem = original.costCenterTypeItems.find(row => row.costCenterId === 9101);
            await prisma.costCenterType.update({ where: { id: original.id }, data: { verified: true, useParticipationStore: true } });
            await prisma.costCenterTypeItem.update({ where: { id: firstItem.id }, data: { participation: true } });
            const localOnly = await prisma.costCenterTypeItem.create({ data: {
              costCenterTypeId: original.id, costCenterId: 9101, storeId: 9202, participation: true,
            } });
            await erp.client.query("UPDATE tipocentrocusto SET descricao = 'Renamed ERP type', id_situacaocadastro = 2 WHERE id = 90");
            await erp.client.query('UPDATE centrocustoitem SET percentual = 77.25 WHERE id_centrocusto = 90 AND id_loja = 9201');
            await call(types);
            const merged = await localType(90);
            assert.equal(merged.description, 'Renamed ERP type');
            assert.equal(merged.activeStatus, false);
            assert.equal(merged.verified, true);
            assert.equal(merged.useParticipationStore, true);
            assert.deepEqual(merged.costCenterTypeItems.find(row => row.id === firstItem.id),
              { ...firstItem, percentage: 77.25, participation: false });
            assert.equal(merged.costCenterTypeItems.length, 3);
            assert.deepEqual(merged.costCenterTypeItems.find(row => row.id === localOnly.id), localOnly);
            assert.equal(await localType(91), null);
            assert.deepEqual(await notifications(), []);
          });

          await t.test('a missing store aborts the VRMaster import after earlier local upserts were committed', async () => {
            await erp.client.query(`
              UPDATE tipocentrocusto SET descricao = 'Committed before failure' WHERE id = 90;
              INSERT INTO tipocentrocusto VALUES (92, 'Synthetic invalid store type', 1, 1, true);
              INSERT INTO centrocustoitem (id_centrocusto, centrocusto1, centrocusto2, centrocusto3, id_loja, percentual)
              VALUES (92, 1, 1, 1, 9299, 100);
            `);
            try {
              const error = await call(types, { status: 500 });
              assert.equal(error.message, 'Failed to cost center types');
              assert.equal((await localType(90)).description, 'Committed before failure');
              assert.deepEqual((await localType(92)).costCenterTypeItems, []);
              assert.equal((await erpItems(92)).length, 1);
            } finally {
              await erp.client.query('DELETE FROM centrocustoitem WHERE id_centrocusto = 92; DELETE FROM tipocentrocusto WHERE id = 92;');
            }
          });

          const providerCycle = ['MobileLoginSP.login', 'DbExplorerSP.executeQuery', 'MobileLoginSP.logout'];
          await t.test('Sankhya login and query errors retain their status before either database is written', async () => {
            const login = upstream.replies.get(upstream.services.login);
            upstream.replies.set(upstream.services.login, { body: { status: '0', statusMessage: 'Synthetic login rejection' } });
            try {
              assert.equal((await call(sankhya, { status: 401 })).message, 'Synthetic login rejection');
            } finally { upstream.replies.set(upstream.services.login, login); }
            assert.deepEqual(upstream.calls.splice(0), [providerCycle[0]]);
            const query = upstream.replies.get(upstream.services.query);
            upstream.replies.set(upstream.services.query, { body: { status: '0', statusMessage: 'Synthetic query rejection' } });
            try {
              assert.equal((await call(sankhya, { status: 400 })).message, 'Synthetic query rejection');
            } finally { upstream.replies.set(upstream.services.query, query); }
            assert.deepEqual(upstream.calls.splice(0), providerCycle);
            assert.equal(await erpHeader(101), undefined);
            assert.equal(await localType(101), null);
            assert.deepEqual(await notifications(), []);
          });

          await t.test('Sankhya imports mapped rows, copies the ERP template, and skips already associated codes', async () => {
            queryResult.rows = [['701', 'Synthetic Sankhya center']];
            const rows = await call(sankhya, { body: { sql: 'IGNORED' } });
            assert.deepEqual(rows, [{ CODCENCUS: 701, DESCRCENCUS: 'Synthetic Sankhya center' }]);
            assert.deepEqual(upstream.calls.splice(0), providerCycle);
            assert.deepEqual(await erpHeader(101), { id: 101, descricao: 'Synthetic Sankhya center',
              id_situacaocadastro: 1, id_grupoeconomico: 1, utilizapercentual: true });
            assert.deepEqual(await erpItems(101), await erpItems(21));
            const imported = await localType(101);
            assert.equal(imported.codcencus_sankhya, 701);
            assert.equal(imported.verified, false);
            assert.equal(imported.useParticipationStore, false);
            assert.equal(imported.useParticipationCostCenter, false);
            assert.deepEqual(imported.costCenterTypeItems.map(({ costCenterId, storeId, percentage, participation }) =>
              [costCenterId, storeId, percentage, participation]), [[9101, 9201, 100, false]]);
            const [notification] = await notifications();
            assert.deepEqual(notification.data, { costCenterTypeId: 101 });
            assert.deepEqual(notification.recipients.map(row => row.userId), [system.users.editor.id]);
            assert.deepEqual(await call(sankhya), []);
            assert.equal(await erpHeader(102), undefined);
            assert.equal((await notifications()).length, 1);
          });

          await t.test('a failed ERP item copy rolls the header back and retry creates just one type', async () => {
            queryResult.rows = [['702', 'Synthetic retry center']];
            await erp.client.query('ALTER TABLE centrocustoitem ADD CONSTRAINT synthetic_copy_failure CHECK (id_centrocusto <> 102)');
            try {
              await call(sankhya, { status: 500 });
              assert.equal(await erpHeader(102), undefined);
              assert.deepEqual(await erpItems(102), []);
              assert.equal(await receipt(702), undefined);
              assert.equal(await localType(102), null);
              assert.equal((await notifications()).length, 1);
            } finally {
              await erp.client.query('ALTER TABLE centrocustoitem DROP CONSTRAINT synthetic_copy_failure');
            }
            assert.deepEqual(await call(sankhya), [{ CODCENCUS: 702, DESCRCENCUS: 'Synthetic retry center' }]);
            assert.equal((await erpHeader(102)).descricao, 'Synthetic retry center');
            assert.equal((await localType(102)).codcencus_sankhya, 702);
            assert.deepEqual(await erpItems(102), await erpItems(21));
            assert.deepEqual(await call(sankhya), []);
            assert.equal(await erpHeader(103), undefined);
            assert.equal((await notifications()).length, 2);
          });

          await t.test('an empty template or one with no level-three match returns 404 before synchronization', async () => {
            const original = await localType(21);
            await erp.client.query('DELETE FROM centrocustoitem WHERE id_centrocusto = 21');
            const insertTemplate = third => erp.client.query(`
              INSERT INTO centrocustoitem (id_centrocusto, centrocusto1, centrocusto2, centrocusto3, id_loja, percentual)
              VALUES (21, 1, 1, $1, 9201, 100)
            `, [third]);
            try {
              // No new codes means no template dependency.
              queryResult.rows = [['701', 'Already linked']];
              assert.deepEqual(await call(sankhya), []);
              queryResult.rows = [['703', 'Synthetic invalid template']];
              for (const third of [null, 9]) {
                if (third !== null) await insertTemplate(third);
                await call(sankhya, { status: 404 });
                assert.equal(await erpHeader(103), undefined);
                assert.deepEqual(await erpItems(103), []);
                assert.equal(await localType(103), null);
                assert.deepEqual(await localType(21), original);
                assert.deepEqual((await notifications()).map(row => row.data), [
                  { costCenterTypeId: 101 }, { costCenterTypeId: 102 },
                ]);
              }
            } finally {
              await erp.client.query('DELETE FROM centrocustoitem WHERE id_centrocusto = 21');
              await insertTemplate(1);
            }
          });
          const importWithoutNotification = async status => {
            const before = await notifications();
            const events = [];
            const subscription = system.app.get(NotificationsService).stream(system.users.editor.id)
              .subscribe(event => { if (event.type === 'notification.created') events.push(event); });
            try {
              const response = await call(sankhya, { status });
              assert.deepEqual(await notifications(), before);
              assert.deepEqual(events, []);
              return response;
            } finally {
              subscription.unsubscribe();
            }
          };

          await t.test('a rejected local Sankhya association leaves the ERP copy but sends no notification', async () => {
            queryResult.rows = [['704', 'Synthetic rejected association']];
            await fixture.client.query('ALTER TABLE "CostCenterType" ADD CONSTRAINT synthetic_association_failure CHECK (codcencus_sankhya <> 704)');
            try {
              await importWithoutNotification(500);
              assert.equal((await erpHeader(103)).descricao, 'Synthetic rejected association');
              assert.deepEqual(await erpItems(103), await erpItems(21));
              assert.equal((await localType(103)).codcencus_sankhya, null);
              assert.equal(await prisma.costCenterType.count({ where: { codcencus_sankhya: 704 } }), 0);
            } finally {
              await fixture.client.query('ALTER TABLE "CostCenterType" DROP CONSTRAINT synthetic_association_failure');
            }
          });

          await t.test('a rejected commit after notification creation rolls back the local link without emitting SSE', async () => {
            queryResult.rows = [['705', 'Synthetic rejected notification']];
            // Let the nested write return successfully, then fail the transaction at COMMIT.
            await fixture.client.query(`
              CREATE FUNCTION reject_notification_commit() RETURNS trigger LANGUAGE plpgsql AS $$
              BEGIN
                RAISE EXCEPTION 'Synthetic notification commit failure';
              END $$;
              CREATE CONSTRAINT TRIGGER synthetic_notification_failure AFTER INSERT ON "Notification"
              DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
              WHEN (NEW.data->>'costCenterTypeId' = '104') EXECUTE FUNCTION reject_notification_commit();
            `);
            try {
              await importWithoutNotification(500);
              assert.equal((await erpHeader(104)).descricao, 'Synthetic rejected notification');
              assert.deepEqual(await erpItems(104), await erpItems(21));
              assert.equal((await localType(104)).codcencus_sankhya, null);
              assert.equal(await prisma.costCenterType.count({ where: { codcencus_sankhya: 705 } }), 0);
            } finally {
              await fixture.client.query('DROP TRIGGER synthetic_notification_failure ON "Notification"; DROP FUNCTION reject_notification_commit()');
            }
          });

          await t.test('a Sankhya association succeeds without recipients and remains linked on retry', async () => {
            queryResult.rows = [['706', 'Synthetic center without recipients']];
            const where = { id: system.users.editor.id };
            await prisma.user.update({ where, data: { notifyCostCenterType: false } });
            try {
              assert.deepEqual(await importWithoutNotification(201), [
                { CODCENCUS: 706, DESCRCENCUS: 'Synthetic center without recipients' },
              ]);
              assert.equal((await localType(105)).codcencus_sankhya, 706);
              assert.deepEqual(await erpItems(105), await erpItems(21));
              assert.deepEqual(await importWithoutNotification(201), []);
              assert.equal(await erpHeader(106), undefined);
            } finally {
              await prisma.user.update({ where, data: { notifyCostCenterType: true } });
            }
          });
          await t.test('a later ERP failure keeps the first code committed and retry only imports the remaining code', async () => {
            queryResult.rows = [['707', 'Synthetic first code'], ['708', 'Synthetic remaining code']];
            await erp.client.query(`
              INSERT INTO centrocustoitem (id_centrocusto, centrocusto1, centrocusto2, centrocusto3, id_loja, percentual)
              VALUES (21, 1, 1, 9, NULL, NULL);
              ALTER TABLE centrocustoitem ADD CONSTRAINT synthetic_second_copy_failure CHECK (id_centrocusto <> 107);
            `);
            const service = system.app.get(NotificationsService);
            const events = [];
            const subscription = service.stream(system.users.editor.id).subscribe(event => {
              if (event.type === 'notification.created') events.push(JSON.parse(event.data).notificationId);
            });
            try {
              try {
                await call(sankhya, { status: 500 });
              } finally {
                await erp.client.query('ALTER TABLE centrocustoitem DROP CONSTRAINT synthetic_second_copy_failure');
              }
              const first = await localType(106);
              assert.equal(first.codcencus_sankhya, 707);
              // Both template items are copied in VRMaster. Only the level-three match is imported in PDT.
              assert.deepEqual(await erpItems(106), await erpItems(21));
              assert.deepEqual(first.costCenterTypeItems.map(item => item.costCenterId), [9101]);
              assert.equal(await erpHeader(107), undefined);
              assert.deepEqual(await erpItems(107), []);
              assert.equal(await localType(107), null);
              assert.equal(events.length, 1);
              assert.deepEqual(await call(sankhya), [{ CODCENCUS: 708, DESCRCENCUS: 'Synthetic remaining code' }]);
              assert.equal((await localType(107)).codcencus_sankhya, 708);
              assert.equal(await erpHeader(108), undefined);
              const notices = (await notifications()).slice(-2);
              assert.deepEqual(notices.map(row => row.data.costCenterTypeId), [106, 107]);
              assert.deepEqual(events, notices.map(row => row.id));
            } finally {
              subscription.unsubscribe();
            }
          });
          await t.test('a code linked during the VRMaster refresh returns 409 without notifying twice', async () => {
            queryResult.rows = [['709', 'Synthetic conflicting code']];
            // Introduce a competing link after the initial filter but before the final association.
            await fixture.client.query(`
              CREATE FUNCTION link_code_during_import() RETURNS trigger LANGUAGE plpgsql AS $$
              BEGIN
                UPDATE "CostCenterType" SET codcencus_sankhya = 709 WHERE id_costcentertype_vr = 90;
                RETURN NEW;
              END $$;
              CREATE TRIGGER synthetic_link_conflict AFTER INSERT ON "CostCenterType"
              FOR EACH ROW WHEN (NEW.id_costcentertype_vr = 108) EXECUTE FUNCTION link_code_during_import();
            `);
            try {
              await importWithoutNotification(409);
              assert.equal((await localType(90)).codcencus_sankhya, 709);
              assert.equal((await localType(108)).codcencus_sankhya, null);
              assert.deepEqual(await erpItems(108), await erpItems(21));
              assert.deepEqual(await importWithoutNotification(201), []);
              assert.equal(await erpHeader(109), undefined);
            } finally {
              await fixture.client.query('DROP TRIGGER synthetic_link_conflict ON "CostCenterType"; DROP FUNCTION link_code_during_import()');
            }
          });
          const assertNoRuntimeLocks = async () => {
            const { rows } = await erp.client.query(`
              SELECT l.pid FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
              WHERE a.datname = current_database() AND a.usename = 'pdt_runtime' AND l.locktype = 'advisory'
            `);
            assert.deepEqual(rows, []);
          };
          const service = system.app.get(CostCentersService);
          await t.test('HTTP and job imports of the same code wait through the PDT commit and notify once', async () => {
            await assertNoRuntimeLocks();
            queryResult.rows = [['710', 'Concurrent Sankhya center']];
            const before = await notifications();
            const pending = [];
            await fixture.client.query(`
              CREATE FUNCTION hold_sankhya_link() RETURNS trigger LANGUAGE plpgsql AS $$
              BEGIN
                PERFORM pg_advisory_xact_lock(780157);
                RETURN NEW;
              END $$;
              CREATE TRIGGER hold_link BEFORE UPDATE OF codcencus_sankhya ON "CostCenterType"
              FOR EACH ROW WHEN (NEW.codcencus_sankhya = 710) EXECUTE FUNCTION hold_sankhya_link();
            `);
            try {
              await fixture.client.query('SELECT pg_advisory_lock(780157)');
              const web = call(sankhya);
              pending.push(web);
              web.catch(() => {});
              await waitForBlockedRuntimeTransactions(fixture.client, 1);
              assert.equal((await erpHeader(109)).descricao, 'Concurrent Sankhya center');
              assert.equal((await localType(109)).codcencus_sankhya, null);
              const job = service.getCostCenterFromSankhya();
              pending.push(job);
              job.catch(() => {});
              await waitForBlockedRuntimeTransactions(fixture.client, 2, erp.database);
              assert.equal(await erpHeader(110), undefined);
            } finally {
              await fixture.client.query('SELECT pg_advisory_unlock(780157)');
              await Promise.allSettled(pending);
              await fixture.client.query('DROP TRIGGER hold_link ON "CostCenterType"; DROP FUNCTION hold_sankhya_link()');
            }
            assert.deepEqual(await Promise.all(pending), [
              [{ CODCENCUS: 710, DESCRCENCUS: 'Concurrent Sankhya center' }], [],
            ]);
            assert.equal(await erpHeader(110), undefined);
            assert.deepEqual(await erpItems(109), await erpItems(21));
            assert.equal((await localType(109)).codcencus_sankhya, 710);
            const added = (await notifications()).slice(before.length);
            assert.deepEqual(added.map(row => row.data.costCenterTypeId), [109]);
            await assertNoRuntimeLocks();
          });

          await t.test('a busy Sankhya import only blocks new codes and returns 409 before copying or notifying', async () => {
            const key = ['pdt-connect:cost-center-types:sankhya'];
            const before = await notifications();
            await erp.client.query('SELECT pg_advisory_lock(hashtext($1))', key);
            try {
              queryResult.rows = [['710', 'Already linked']];
              assert.deepEqual(await call(sankhya), []);
              queryResult.rows = [['711', 'Busy import']];
              await call(sankhya, { status: 409 });
              assert.equal(await erpHeader(110), undefined);
              assert.equal(await localType(110), null);
              assert.deepEqual(await notifications(), before);
              await assertNoRuntimeLocks();
            } finally {
              await erp.client.query('SELECT pg_advisory_unlock(hashtext($1))', key);
            }
          });

          await t.test('Sankhya and manual creation reserve different VRMaster IDs', async () => {
            queryResult.rows = [['711', 'Imported in parallel'], ['711', 'Imported in parallel']];
            const [rows, manual] = await raceVrAllocation(erp, fixture.client,
              () => call(sankhya),
              () => service.createCostCenterType({
                description: 'Manual in parallel', verified: false,
                useParticipationStore: false, useParticipationCostCenter: false,
                costCenterTypeItems: [{ costCenterId: 9102, storeId: 9202, percentage: 100 }],
              }),
            );
            assert.deepEqual(rows, [{ CODCENCUS: 711, DESCRCENCUS: 'Imported in parallel' }]);
            assert.equal((await localType(110)).codcencus_sankhya, 711);
            assert.deepEqual(await erpItems(110), await erpItems(21));
            assert.equal(manual.id_costcentertype_vr, 111);
            assert.equal((await erpHeader(111)).descricao, 'Manual in parallel');
            assert.deepEqual((await erpItems(111)).map(row => row.id_loja), [9202]);
            await assertNoRuntimeLocks();
          });
          await t.test('retry after a failed link or local commit reuses both original copies and notifies once', async () => {
            queryResult.rows = [['704', 'Synthetic rejected association'], ['705', 'Synthetic rejected notification']];
            const before = await notifications();
            const original = await Promise.all([103, 104].map(erpItems));
            const events = [];
            const subscription = system.app.get(NotificationsService).stream(system.users.editor.id).subscribe(event => {
              if (event.type === 'notification.created') events.push(JSON.parse(event.data).notificationId);
            });
            try {
              assert.deepEqual(await call(sankhya), [
                { CODCENCUS: 704, DESCRCENCUS: 'Synthetic rejected association' },
                { CODCENCUS: 705, DESCRCENCUS: 'Synthetic rejected notification' },
              ]);
              assert.equal((await localType(103)).codcencus_sankhya, 704);
              assert.equal((await localType(104)).codcencus_sankhya, 705);
              assert.equal(await erpHeader(112), undefined);
              assert.deepEqual(await Promise.all([103, 104].map(erpItems)), original);
              assert.deepEqual(await call(sankhya), []);
              const added = (await notifications()).slice(before.length);
              assert.deepEqual(added.map(row => row.data.costCenterTypeId), [103, 104]);
              assert.deepEqual(events, added.map(row => row.id));
              await assertNoRuntimeLocks();
            } finally {
              subscription.unsubscribe();
            }
          });
          await t.test('missing receipt storage or a rejected receipt insert cannot leave an ERP copy', async () => {
            queryResult.rows = [['712', 'Synthetic withheld receipt']];
            await erp.client.query('ALTER TABLE pdtconnect.sankhya_cost_center_type_receipts RENAME TO unavailable_receipts');
            try {
              await importWithoutNotification(500);
              assert.equal(await erpHeader(112), undefined);
            } finally {
              await erp.client.query('ALTER TABLE pdtconnect.unavailable_receipts RENAME TO sankhya_cost_center_type_receipts');
            }
            await erp.client.query('REVOKE INSERT ON pdtconnect.sankhya_cost_center_type_receipts FROM pdt_runtime');
            try {
              await importWithoutNotification(500);
              assert.equal(await erpHeader(112), undefined);
              assert.deepEqual(await erpItems(112), []);
              assert.equal(await receipt(712), undefined);
              assert.equal(await localType(112), null);
            } finally {
              await erp.client.query('GRANT INSERT ON pdtconnect.sankhya_cost_center_type_receipts TO pdt_runtime');
            }
            await assertNoRuntimeLocks();
          });

          await t.test('a lost ERP commit response survives bootstrap and recovers without recopying changed items', async ctx => {
            const source = ['712', 'Synthetic lost confirmation'];
            queryResult.rows = [source];
            const pg = system.app.get(PgService);
            const transaction = pg.transaction.bind(pg);
            // Drop only the response to the actual committed business transaction.
            const interruption = ctx.mock.method(pg, 'transaction', async (...args) => {
              const result = await transaction(...args);
              if (result !== undefined) throw new Error('Synthetic lost ERP response');
              return result;
            });
            try {
              await importWithoutNotification(500);
            } finally {
              interruption.mock.restore();
            }
            const committed = await receipt(712);
            assert.equal(committed.vr_type_id, 112);
            const originalItems = await erpItems(112);
            assert.deepEqual(originalItems, await erpItems(21));
            assert.equal(await localType(112), null);
            await bootstrapErp();
            assert.deepEqual(await receipt(712), committed);

            queryResult.rows = [['712', 'Different upstream description']];
            await importWithoutNotification(409);
            queryResult.rows = [source];
            // Even an unmapped item is part of the original copy.
            await erp.client.query('UPDATE centrocustoitem SET percentual = 0 WHERE id_centrocusto = 112 AND centrocusto3 = 9');
            try {
              await importWithoutNotification(409);
              assert.equal(await localType(112), null);
              assert.equal(await erpHeader(113), undefined);
            } finally {
              await erp.client.query('UPDATE centrocustoitem SET percentual = NULL WHERE id_centrocusto = 112 AND centrocusto3 = 9');
            }

            const refresh = service.getCostCenterTypeFromVR.bind(service);
            const edit = ctx.mock.method(service, 'getCostCenterTypeFromVR', async (...args) => {
              const result = await refresh(...args);
              await erp.client.query('UPDATE tipocentrocusto SET id_situacaocadastro = 0 WHERE id = 112');
              return result;
            });
            try {
              await importWithoutNotification(409);
              assert.equal((await localType(112)).codcencus_sankhya, null);
            } finally {
              edit.mock.restore();
              await erp.client.query('UPDATE tipocentrocusto SET id_situacaocadastro = 1 WHERE id = 112');
            }
            const before = await notifications();
            assert.deepEqual(await service.getCostCenterFromSankhya(), [{ CODCENCUS: 712, DESCRCENCUS: source[1] }]);
            assert.deepEqual(await call(sankhya), []);
            assert.equal((await localType(112)).codcencus_sankhya, 712);
            assert.deepEqual(await receipt(712), committed);
            assert.deepEqual(await erpItems(112), originalItems);
            assert.equal(await erpHeader(113), undefined);
            assert.deepEqual((await notifications()).slice(before.length).map(row => row.data.costCenterTypeId), [112]);
            await assertNoRuntimeLocks();
          });
          await t.test('a link created during refresh is neither overwritten nor announced a second time', async () => {
            await fixture.client.query(`
              CREATE FUNCTION set_competing_link() RETURNS trigger LANGUAGE plpgsql AS $$
              BEGIN
                NEW.codcencus_sankhya := CASE WHEN NEW.id_costcentertype_vr = 113 THEN 713 ELSE 799 END;
                RETURN NEW;
              END $$;
              CREATE TRIGGER competing_link BEFORE INSERT ON "CostCenterType"
                FOR EACH ROW WHEN (NEW.id_costcentertype_vr IN (113, 114)) EXECUTE FUNCTION set_competing_link();
            `);
            try {
              queryResult.rows = [['713', 'Synthetic same link']];
              assert.deepEqual(await importWithoutNotification(201), []);
              assert.equal((await localType(113)).codcencus_sankhya, 713);
              queryResult.rows = [['714', 'Synthetic competing link']];
              await importWithoutNotification(409);
              assert.equal((await localType(114)).codcencus_sankhya, 799);
            } finally {
              await fixture.client.query('DROP TRIGGER competing_link ON "CostCenterType"; DROP FUNCTION set_competing_link()');
            }
            await importWithoutNotification(409);
            assert.equal((await localType(114)).codcencus_sankhya, 799);
            assert.equal((await receipt(714)).vr_type_id, 114);
            assert.equal(await erpHeader(115), undefined);
          });

          await t.test('a missing recorded copy blocks automatic recreation and reuse of its ERP ID', async () => {
            await erp.client.query('DELETE FROM centrocustoitem WHERE id_centrocusto = 114; DELETE FROM tipocentrocusto WHERE id = 114');
            queryResult.rows = [['714', 'Synthetic competing link']];
            await importWithoutNotification(409);
            queryResult.rows = [['715', 'Synthetic recycled ID']];
            await importWithoutNotification(409);
            assert.equal(await erpHeader(114), undefined);
            assert.deepEqual(await erpItems(114), []);
            assert.equal((await receipt(714)).vr_type_id, 114);
            assert.equal(await receipt(715), undefined);
            await assertNoRuntimeLocks();
          });
          assert.deepEqual(upstream.errors, []);
        } finally {
          await system.close();
        }
      });
    } finally {
      await upstream.close();
    }
  } finally {
    await fixture.close();
  }
});
