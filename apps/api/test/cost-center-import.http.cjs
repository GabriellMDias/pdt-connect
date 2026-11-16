const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { test } = require('node:test');
const axios = require('axios');
const request = require('supertest');
const { HttpService } = require('@nestjs/axios');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { costCentersOpenApi } = require('../scripts/cost-centers-openapi.cjs');
const { CostCentersController } = require('../src/adm/cost-centers/cost-centers.controller');
const { CostCentersService } = require('../src/adm/cost-centers/cost-centers.service');
const { SnkApiService } = require('../src/snk-api/snk-api.service');
const { NotificationsService } = require('../src/notifications/notifications.service');
const { ParametersService } = require('../src/config/parameters/parameters.service');
const { EmailService } = require('../src/email/email.service');

async function startSankhya() {
  const session = 'synthetic-sankhya-session';
  const username = 'synthetic-sankhya-user';
  const password = 'synthetic-sankhya-password';
  const calls = [];
  const scenario = { rows: [], failLogin: false, failQuery: false };
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const serviceName = url.searchParams.get('serviceName');
      assert.equal(req.method, 'POST');
      assert.equal(url.pathname, '/mge/service.sbr');
      assert.equal(url.searchParams.get('outputType'), 'json');
      assert.equal(payload.serviceName, serviceName);
      calls.push(serviceName);

      const reply = { serviceName, status: '1' };
      if (serviceName === 'MobileLoginSP.login') {
        assert.ok(payload.requestBody.NOMUSU.$ === username && payload.requestBody.INTERNO.$ === password);
        assert.equal(payload.requestBody.KEEPCONNECTED.$, 'N');
        if (scenario.failLogin) Object.assign(reply, { status: '0', statusMessage: 'Synthetic login rejection' });
        else res.setHeader('Set-Cookie', `JSESSIONID=${session}; HttpOnly`);
      } else {
        assert.ok(req.headers.cookie === `JSESSIONID=${session}`);
        if (serviceName === 'DbExplorerSP.executeQuery') {
          assert.match(payload.requestBody.sql, /FROM TSICUS WHERE CODCENCUSPAI = 201300 AND ATIVO = 'S'/);
          if (scenario.failQuery) Object.assign(reply, { status: '0', statusMessage: 'Synthetic query rejection' });
          else reply.responseBody = { rows: scenario.rows, fieldsMetadata: [
            { name: 'DESCRCENCUS', order: 2, userType: 'S' }, { name: 'CODCENCUS', order: 1, userType: 'I' },
          ] };
        } else assert.equal(serviceName, 'MobileLoginSP.logout');
      }

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(reply));
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: '0', statusMessage: 'Unexpected fixture request' }));
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const parameters = new Map([
    ['sankhya.base_url', 'http://127.0.0.1'],
    ['sankhya.port', server.address().port],
    ['sankhya.username', username],
    ['sankhya.password', password],
  ]);
  return {
    calls, scenario,
    http: new HttpService(axios.create({ proxy: false, maxRedirects: 0, timeout: 5000 })),
    async getEffectiveByCode(code) {
      assert.ok(parameters.has(code));
      return { value: parameters.get(code) };
    },
    async close() {
      const closed = new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      server.closeAllConnections();
      await closed;
    },
  };
}

test('ERP cost center imports preserve real HTTP, authorization and cross-database effects', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const erp = await fixture.createDatabase('ccimport');
    for (const sql of ['cost-center-allocation.sql', 'cost-center-import.sql']) {
      await erp.client.query(readFileSync(require.resolve('./support/' + sql), 'utf8'));
    }
    const upstream = await startSankhya();
    try {
      await withEnvironment({ ...fixtureEnvironment(fixture), PG_DATABASE_DATABASE: erp.database, PG_DATABASE_USER: 'pdt_runtime' }, async () => {
        const system = await createAuthenticatedApplication({
          controllers: [CostCentersController],
          providers: [CostCentersService, SnkApiService, NotificationsService,
            { provide: HttpService, useValue: upstream.http },
            { provide: ParametersService, useValue: {
              getEffectiveByCode: upstream.getEffectiveByCode, getRawEffectiveByCode: async () => ({ value: false }),
            } },
            { provide: EmailService, useValue: { sendMail: async () => assert.fail('Email is outside this fixture') } }],
          seed: async prisma => {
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
            WHERE id_centrocusto = $1 ORDER BY id
          `, [id])).rows;
          const notifications = () => prisma.notification.findMany({
            where: { type: 'cost-center-type.created' }, include: { recipients: true }, orderBy: { id: 'asc' },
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
            upstream.scenario.failLogin = true;
            try {
              assert.equal((await call(sankhya, { status: 401 })).message, 'Synthetic login rejection');
            } finally { upstream.scenario.failLogin = false; }
            assert.deepEqual(upstream.calls.splice(0), [providerCycle[0]]);
            upstream.scenario.failQuery = true;
            try {
              assert.equal((await call(sankhya, { status: 400 })).message, 'Synthetic query rejection');
            } finally { upstream.scenario.failQuery = false; }
            assert.deepEqual(upstream.calls.splice(0), providerCycle);
            assert.equal(await erpHeader(101), undefined);
            assert.equal(await localType(101), null);
            assert.deepEqual(await notifications(), []);
          });

          await t.test('Sankhya imports mapped rows, copies the ERP template, and skips already associated codes', async () => {
            upstream.scenario.rows = [['701', 'Synthetic Sankhya center']];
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

          await t.test('a failed ERP item copy leaves a header and retry creates a new ERP ID', async () => {
            upstream.scenario.rows = [['702', 'Synthetic retry center']];
            await erp.client.query('ALTER TABLE centrocustoitem ADD CONSTRAINT synthetic_copy_failure CHECK (id_centrocusto <> 102)');
            try {
              await call(sankhya, { status: 500 });
              assert.equal((await erpHeader(102)).descricao, 'Synthetic retry center');
              assert.deepEqual(await erpItems(102), []);
              assert.equal(await localType(102), null);
              assert.equal((await notifications()).length, 1);
            } finally {
              await erp.client.query('ALTER TABLE centrocustoitem DROP CONSTRAINT synthetic_copy_failure');
            }
            assert.deepEqual(await call(sankhya), [{ CODCENCUS: 702, DESCRCENCUS: 'Synthetic retry center' }]);
            assert.equal((await localType(103)).codcencus_sankhya, 702);
            assert.deepEqual(await erpItems(103), await erpItems(21));
            assert.ok(await erpHeader(102));
            assert.equal(await localType(102), null);
            assert.equal((await notifications()).length, 2);
          });

          await t.test('an empty template leaves an ERP header and notification before local code association fails', async () => {
            upstream.scenario.rows = [['703', 'Synthetic empty-template center']];
            await erp.client.query('DELETE FROM centrocustoitem WHERE id_centrocusto = 21');
            await call(sankhya, { status: 404 });
            assert.ok(await erpHeader(104));
            assert.deepEqual(await erpItems(104), []);
            assert.equal(await localType(104), null);
            assert.equal(await prisma.costCenterType.count({ where: { codcencus_sankhya: 703 } }), 0);
            assert.deepEqual((await notifications()).map(row => row.data), [
              { costCenterTypeId: 101 }, { costCenterTypeId: 103 }, { costCenterTypeId: 104 },
            ]);
          });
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
