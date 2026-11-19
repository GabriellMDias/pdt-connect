const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { dailyResultEditValuesOpenApi } = require('../scripts/daily-result-edit-values-openapi.cjs');
const { DailyResultEditValuesController } = require('../src/adm/dre/daily-result-edit-values/daily-result-edit-values.controller');
const { DailyResultEditValuesService } = require('../src/adm/dre/daily-result-edit-values/daily-result-edit-values.service');
const { MonthlyResultConsolidationsController } = require('../src/adm/dre/monthly-result-consolidations/monthly-result-consolidations.controller');
const { MonthlyResultConsolidationsService } = require('../src/adm/dre/monthly-result-consolidations/monthly-result-consolidations.service');

const route = '/api/dre/daily-result-edit-values';
const statusRoute = '/api/dre/monthly-result-consolidations';
const storeId = 8111;
const emptyStoreId = 8112;
const [center, emptyCenter, duplicatedCenter] = [8211, 8212, 8213];
const competence = { month: '2026-10', storeId };
const month = new Date('2026-10-01');

async function waitForBlockedEdits(client, expected) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const { rows: [activity] } = await client.query(`
      SELECT COUNT(*)::int AS count FROM pg_stat_activity
      WHERE datname = current_database() AND usename = 'pdt_runtime'
        AND wait_event_type = 'Lock' AND cardinality(pg_blocking_pids(pid)) > 0
    `);
    if (activity.count === expected) return;
    await delay(25);
  }
  assert.fail(`expected ${expected} blocked edits in PostgreSQL`);
}

async function seed(prisma) {
  const seeded = await seedUsers(prisma, ['reader', 'operator', 'menuOnly']);
  for (const [role, code] of [
    ['reader', 'dre:consultar'], ['operator', 'dre:consolidar'], ['menuOnly', 'dre:editar-valores'],
  ]) {
    const permission = await prisma.permission.upsert({
      where: { code }, update: { active: true }, create: { code, label: 'Synthetic ' + role },
    });
    await prisma.userPermission.create({
      data: { userId: seeded.users[role].id, permissionId: permission.id },
    });
  }
  await prisma.store.createMany({ data: [
    { id: storeId, cnpj: '00000000008111', storeName: 'Synthetic edit store' },
    { id: emptyStoreId, cnpj: '00000000008112', description: 'Synthetic empty store' },
  ] });
  await prisma.costCenter.createMany({ data: [
    { id: center, description: 'Synthetic active', activeStatus: true },
    { id: emptyCenter, description: 'Synthetic unknown status', activeStatus: null },
    { id: duplicatedCenter, description: 'Synthetic duplicate', activeStatus: false },
  ] });
  const direct = (lineId, order, sourceField, visible = true) => ({
    lineId, order, label: lineId, sourceType: 'DIRECT_FIELD', format: 'money',
    sourceConfig: { sourceField }, visible,
  });
  await prisma.dailyResultLineConfig.createMany({ data: [
    { lineId: 'group', order: 0, label: 'Synthetic group', sourceType: 'GROUP' },
    direct('gross', 1, 'recBruta'),
    direct('deal', 2, 'recCom'),
    direct('tax', 3, 'imposto', false),
    { ...direct('inactive', 4, 'custo'), active: false },
    {
      lineId: 'net', order: 5, label: 'Synthetic net', sourceType: 'SUM', format: 'money',
      calculationConfig: { terms: [{ lineKey: 'gross' }, { lineKey: 'deal', multiplier: -1 }] },
    },
    {
      lineId: 'share', order: 6, label: 'Synthetic share', sourceType: 'PARTICIPATION', format: 'percent',
      calculationConfig: {
        numerator: { lineKey: 'gross' }, denominator: { lineKey: 'gross', scope: 'TOTAL' },
        totalMode: 'FIXED_VALUE', fixedTotalValue: 1,
      },
    },
  ] });
  const raw = { devolucao: 0, imposto: 10, custo: 0, embalagem: 0, quebra: 0, despesaPessoal: 0, despesaOperacional: 0 };
  await prisma.monthlyResult.createMany({ data: [
    { ...raw, storeId, costCenterId: center, date: new Date('2026-10-12'), recBruta: 100, recCom: 20 },
    { ...raw, storeId, costCenterId: duplicatedCenter, date: month, recBruta: 70, recCom: 5 },
    { ...raw, storeId, costCenterId: duplicatedCenter, date: new Date('2026-10-20'), recBruta: 30, recCom: 0 },
    { ...raw, storeId: emptyStoreId, costCenterId: center, date: new Date('2026-09-30'), recBruta: 999, recCom: 100 },
  ] });
  await prisma.monthlyResultConsolidation.create({
    data: { month, storeId, status: 'CONSOLIDATED', consolidatedAt: new Date('2026-11-01'), notes: 'Synthetic close' },
  });
  return seeded;
}

test('manual monthly result adjustments preserve their HTTP, audit and status contracts', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [DailyResultEditValuesController, MonthlyResultConsolidationsController],
        providers: [DailyResultEditValuesService, MonthlyResultConsolidationsService], seed,
      });
      try {
        const { prisma } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await dailyResultEditValuesOpenApi());
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          tokens[role] = (await http.post('/api/auth/login')
            .send({ email: user.email, password: system.password }).expect(201)).body.accessToken;
        }
        async function call(method, status, role, input) {
          const req = http[method](route);
          if (role) req.auth(tokens[role], { type: 'bearer' });
          if (method === 'get') req.query(input);
          else req.send(input);
          const response = await req.expect(status);
          validate(method, route, response);
          return response.body;
        }
        const read = (query = competence, status = 200) => call('get', status, 'reader', query);
        const save = (changes, status = 200, scope = competence) => call('put', status, 'operator', { ...scope, changes });
        const rawRows = () => prisma.monthlyResult.findMany({ orderBy: { id: 'asc' } });
        const audit = () => prisma.monthlyResultManualEditLog.findMany({ orderBy: { id: 'asc' } });
        const statusFor = async (id) => (await http.get(statusRoute)
          .auth(tokens.reader, { type: 'bearer' })
          .query({ initialMonth: competence.month, finalMonth: competence.month, storeIds: id })
          .expect(200)).body[0];
        const firstChange = { costCenterId: center, lineId: 'gross', value: 125.5 };

        await t.test('JWT, read and write grants are distinct from the menu grant', async () => {
          await call('get', 401, null, competence);
          await call('put', 401, null, { ...competence, changes: [firstChange] });
          await call('get', 403, 'operator', competence);
          await call('put', 403, 'reader', { ...competence, changes: [firstChange] });
          await call('put', 403, 'menuOnly', { ...competence, changes: [firstChange] });
          assert.deepEqual(await audit(), []);
        });

        await t.test('the matrix keeps calculated cells read-only and reports absent and duplicate rows', async () => {
          const matrix = await read({ ...competence, month: '2026-10-31' });
          assert.equal(matrix.month, '2026-10-01');
          assert.equal(matrix.storeName, 'Synthetic edit store');
          assert.deepEqual(matrix.lines.map(line => line.lineId), ['group', 'gross', 'deal', 'tax', 'net', 'share']);
          assert.deepEqual(matrix.editableFields, ['recBruta', 'recCom']);
          assert.equal(matrix.lines[0].format, null);
          const [first, empty, duplicate] = matrix.costCenters;
          assert.deepEqual([first.costCenterId, empty.costCenterId, duplicate.costCenterId], [center, emptyCenter, duplicatedCenter]);
          assert.deepEqual(first.cells.gross, { value: 100, editable: true, field: 'recBruta', readonlyReason: null });
          assert.equal(first.cells.net.value, 80);
          assert.equal(first.cells.net.readonlyReason, 'CALCULATED_LINE');
          assert.equal(first.cells.tax.value, 10);
          assert.equal(first.cells.tax.editable, false);
          assert.equal(first.cells.share.value, 0.5);
          assert.equal(empty.activeStatus, null);
          assert.equal(empty.monthlyResultId, null);
          assert.equal(empty.hasMonthlyResult, false);
          assert.equal(empty.cells.gross.value, 0);
          assert.equal(empty.cells.gross.editable, true);
          assert.equal(duplicate.monthlyResultId, null);
          assert.equal(duplicate.duplicateMonthlyResultCount, 2);
          assert.equal(duplicate.cells.gross.value, 100);
          assert.equal(duplicate.cells.gross.readonlyReason, 'DUPLICATE_MONTHLY_RESULT');
          assert.deepEqual([matrix.total.values.net, matrix.total.values.share], [175, 1]);
          assert.equal(matrix.total.cells.gross.readonlyReason, 'TOTAL_CELL');
        });

        await t.test('invalid targets and repeated fields reject the whole request', async () => {
          const before = await rawRows();
          await read({ ...competence, month: '2026-13' }, 400);
          await read({ ...competence, storeId: 99999 }, 400);
          await save([], 400);
          for (const invalid of [
            { ...firstChange, costCenterId: 99999 },
            { ...firstChange, lineId: 'net' },
            { ...firstChange, lineId: 'tax' },
            { ...firstChange, lineId: 'inactive' },
            { ...firstChange, field: 'recCom' },
            { costCenterId: center, value: 20 },
          ]) await save([invalid], 400);
          await save([firstChange, { costCenterId: center, field: 'recBruta', value: 130 }], 400);
          assert.deepEqual(await rawRows(), before);
          assert.deepEqual(await audit(), []);
        });

        await t.test('duplicates and an audit write failure roll back earlier values and logs', async () => {
          const before = await rawRows();
          const duplicate = await save([firstChange, { ...firstChange, costCenterId: duplicatedCenter }], 400);
          assert.match(duplicate.message, /duplicate MonthlyResult/);
          assert.deepEqual(await rawRows(), before);
          assert.deepEqual(await audit(), []);
          await fixture.client.query(`
            ALTER TABLE "MonthlyResultManualEditLog" ADD CONSTRAINT synthetic_reject_value CHECK ("newValue" <> 76.25);
          `);
          try {
            await save([firstChange, { costCenterId: emptyCenter, lineId: 'deal', value: 76.25 }], 500);
            assert.deepEqual(await rawRows(), before);
            assert.deepEqual(await audit(), []);
          } finally {
            await fixture.client.query('ALTER TABLE "MonthlyResultManualEditLog" DROP CONSTRAINT synthetic_reject_value');
          }
        });

        await t.test('each changed field records its actor and previous value, with safe sequential replay', async () => {
          const previousStatus = await statusFor(storeId);
          const changes = [
            { ...firstChange, value: '125.5' },
            { costCenterId: center, field: 'recCom', value: 20 },
            { costCenterId: emptyCenter, field: 'recCom', value: -6.25 },
          ];
          const receipt = await save(changes);
          assert.deepEqual([receipt.createdRows, receipt.updatedRows, receipt.skippedChanges], [1, 1, 1]);
          assert.equal(receipt.affectedConsolidationInference, true);
          assert.deepEqual(receipt.appliedChanges.map(({ costCenterId, lineId, field, previousValue, newValue, action }) =>
            [costCenterId, lineId, field, previousValue, newValue, action]), [
            [center, 'gross', 'recBruta', 100, 125.5, 'UPDATED'],
            [emptyCenter, null, 'recCom', null, -6.25, 'CREATED'],
          ]);
          const values = await prisma.monthlyResult.findMany({ where: { storeId, costCenterId: { in: [center, emptyCenter] } }, orderBy: { costCenterId: 'asc' } });
          assert.deepEqual(values.map(row => [row.id, row.date.toISOString(), row.recBruta, row.recCom, row.imposto]), [
            [receipt.appliedChanges[0].monthlyResultId, '2026-10-12T00:00:00.000Z', 125.5, 20, 10],
            [receipt.appliedChanges[1].monthlyResultId, '2026-10-01T00:00:00.000Z', 0, -6.25, 0],
          ]);
          const logs = await audit();
          assert.deepEqual(logs.map(row => [
            row.monthlyResultId, row.storeId, row.costCenterId, row.month, row.field,
            row.previousValue, row.newValue, row.userId,
          ]), receipt.appliedChanges.map(change => [
            change.monthlyResultId, storeId, change.costCenterId, month, change.field,
            change.previousValue, change.newValue, system.users.operator.id,
          ]));
          assert.equal(previousStatus.status, 'CONSOLIDATED');
          assert.deepEqual(await statusFor(storeId), previousStatus);
          const repeated = await save(changes);
          assert.deepEqual([repeated.createdRows, repeated.updatedRows, repeated.skippedChanges], [0, 0, 3]);
          assert.deepEqual(repeated.appliedChanges, []);
          assert.equal(repeated.affectedConsolidationInference, false);
          assert.deepEqual(await audit(), logs);
        });

        await t.test('a zero-only adjustment creates nothing and nonzero data can trigger inferred status', async () => {
          const scope = { ...competence, storeId: emptyStoreId };
          const before = await statusFor(emptyStoreId);
          assert.deepEqual([before.status, before.source], ['NOT_CONSOLIDATED', 'NONE']);
          assert.equal((await read(scope)).total.values.gross, 0);
          const logs = await audit();
          const zero = await save([{ ...firstChange, value: 0 }], 200, scope);
          assert.deepEqual([zero.createdRows, zero.skippedChanges], [0, 1]);
          assert.deepEqual(await audit(), logs);
          assert.deepEqual(await statusFor(emptyStoreId), before);
          const receipt = await save([firstChange], 200, scope);
          assert.equal(receipt.createdRows, 1);
          const inferred = await statusFor(emptyStoreId);
          assert.deepEqual([inferred.status, inferred.source], ['CONSOLIDATED', 'INFERRED_FROM_MONTHLY_RESULT']);
          assert.equal(await prisma.monthlyResultConsolidation.count({ where: { storeId: emptyStoreId } }), 0);
        });

        await t.test('overlapping PUTs create one new row and audit the committed previous value', async () => {
          const client = fixture.client;
          const scope = { ...competence, storeId: emptyStoreId };
          const gross = { costCenterId: emptyCenter, field: 'recBruta', value: 44 };
          const deal = { costCenterId: emptyCenter, field: 'recCom', value: 6.25 };
          await client.query(`
            CREATE FUNCTION synthetic_block_edit_insert() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
              PERFORM pg_advisory_xact_lock(821221);
              RETURN NEW;
            END;
            $$;
            CREATE TRIGGER synthetic_block_edit_insert BEFORE INSERT ON "MonthlyResult"
            FOR EACH ROW WHEN (NEW."storeId" = ${emptyStoreId} AND NEW."costCenterId" = ${emptyCenter}
              AND NEW.date = TIMESTAMP '2026-10-01')
            EXECUTE FUNCTION synthetic_block_edit_insert();
          `);

          const pending = [];
          const start = (changes, target) => {
            const operation = save(changes, 200, target);
            pending.push(operation);
            operation.catch(() => {});
          };
          await client.query('SELECT pg_advisory_lock(821221)');
          try {
            start([gross, deal], scope);
            await waitForBlockedEdits(client, 1);
            start([gross, { ...deal, value: 12.5 }], { ...scope, month: '2026-10-31' });
            await waitForBlockedEdits(client, 2);
            const separate = await save([{ ...firstChange, value: 126.5 }]);
            assert.equal(separate.updatedRows, 1);
          } finally {
            await client.query('SELECT pg_advisory_unlock(821221)');
            await Promise.allSettled(pending);
            await client.query('DROP TRIGGER synthetic_block_edit_insert ON "MonthlyResult"');
            await client.query('DROP FUNCTION synthetic_block_edit_insert()');
          }

          const [first, second] = await Promise.all(pending);
          const rows = await prisma.monthlyResult.findMany({ where: { storeId: scope.storeId, costCenterId: emptyCenter, date: month } });
          assert.equal(rows.length, 1);
          assert.deepEqual([rows[0].recBruta, rows[0].recCom], [44, 12.5]);
          assert.deepEqual([first.createdRows, first.updatedRows, first.skippedChanges], [1, 0, 0]);
          assert.deepEqual([second.createdRows, second.updatedRows, second.skippedChanges], [0, 1, 1]);
          const history = (await audit()).filter(log => log.storeId === scope.storeId && log.costCenterId === emptyCenter);
          assert.deepEqual(history.map(log => [log.monthlyResultId, log.field, log.previousValue, log.newValue]), [
            [rows[0].id, 'recBruta', null, 44],
            [rows[0].id, 'recCom', null, 6.25],
            [rows[0].id, 'recCom', 6.25, 12.5],
          ]);
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
