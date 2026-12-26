const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const request = require('supertest');
const { withCostCenterTypesFixture, rejectNotificationCommits } = require('./support/cost-center-types-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { notificationStream } = require('./support/notification-stream.cjs');
const { raceVrAllocation } = require('./support/cost-center-concurrency.cjs');
const { waitForBlockedRuntimeTransactions } = require('./support/postgres-locks.cjs');
const { costCentersOpenApi } = require('../scripts/cost-centers-openapi.cjs');
const { PgService } = require('../src/db/pg/pg.service');
const { NotificationsService } = require('../src/notifications/notifications.service');

test('allocation types preserve HTTP permissions and actual writes across disposable PDT and ERP databases', { timeout: 180000 }, async t => {
  await withCostCenterTypesFixture(async ({ system, fixture, erp, bootstrapErp }) => {
    await system.app.listen(0, '127.0.0.1');
    const server = system.app.getHttpServer();
    const http = request(server);
    const validate = responseContract(await costCentersOpenApi());
    const tokens = {};
    for (const role of Object.keys(system.users).filter(role => role !== 'inactive')) {
      const login = await http.post('/api/auth/login').send({ email: system.users[role].email, password: system.password }).expect(201);
      tokens[role] = login.body.accessToken;
    }
    const paths = Object.fromEntries(Object.entries({ create: 'create-cost-center-type', update: 'update-cost-center-type/{id}',
      remove: 'delete-cost-center-type/{id}', list: 'find-all-cost-center-types', one: 'find-one-cost-center-type/{id}' })
      .map(([key, suffix]) => [key, '/api/cost-centers/' + suffix]));
    const call = async (method, route, { id, body, key, status = 200, role = 'full', empty = false } = {}) => {
      let operation = http[method](route.replace('{id}', String(id)));
      if (role) operation = operation.auth(tokens[role], { type: 'bearer' });
      if (key !== undefined) operation = operation.set('Idempotency-Key', key);
      if (body !== undefined) operation = operation.send(body);
      const response = await operation.expect(status);
      if (empty) { assert.equal(response.text, ''); assert.equal(response.headers['content-type'], undefined); }
      else validate(method, route, response);
      return response.body;
    };
    const item = (costCenterId = 9101, storeId = 9201, percentage = 100) => ({ costCenterId, storeId, percentage });
    const allocation = (description, costCenterTypeItems = [item()], overrides = {}) => ({ description,
      verified: false, useParticipationStore: false, useParticipationCostCenter: false, costCenterTypeItems, ...overrides });
    const create = body => call('post', paths.create, { body, status: 201 });
    const erpItems = async id => (await erp.client.query('SELECT centrocusto3, id_loja, percentual FROM centrocustoitem WHERE id_centrocusto = $1 ORDER BY id', [id])).rows;
    const erpHeader = async id => (await erp.client.query('SELECT * FROM tipocentrocusto WHERE id = $1', [id])).rows[0];
    let percentageType;

    await t.test('all five operations require JWT and their own named permission before writing', async () => {
      for (const [method, route, wrongRole] of [['post', paths.create, 'reader'], ['patch', paths.update, 'creator'],
        ['delete', paths.remove, 'reader'], ['get', paths.list, 'creator'], ['get', paths.one, 'editor']]) {
        for (const [role, status] of [[null, 401], ['denied', 403], [wrongRole, 403]]) {
          await call(method, route, { id: 9999, body: method === 'post' ? allocation('Denied') : undefined, role, status });
        }
      }
      assert.equal(await system.prisma.costCenterType.count(), 0);
      assert.equal((await erp.client.query('SELECT count(*)::int AS count FROM tipocentrocusto')).rows[0].count, 3);
      assert.equal((await erp.client.query("SELECT has_schema_privilege('pdt_runtime', 'public', 'CREATE') AS allowed")).rows[0].allowed, false);
    });

    await t.test('percentage creation converts numeric input and writes both stores plus real notification recipients', async () => {
      percentageType = await call('post', paths.create, { role: 'creator', status: 201, body: allocation('Percentage', [
        { costCenterId: '9101', storeId: '9201', percentage: '60' }, item(9102, 9202, 40),
      ]) });
      assert.equal(percentageType.activeStatus, true);
      assert.equal(percentageType.costCenterTypeItems, undefined);
      assert.deepEqual(await call('get', paths.one, { id: percentageType.id, role: 'reader' }), percentageType);
      const listing = await call('get', paths.list, { role: 'reader' });
      assert.equal(listing[0].costCenterTypeItems.length, 2);
      assert.ok(listing[0].costCenterTypeItems.every(row => row.costCenterTypeId === percentageType.id && Number.isInteger(row.id)));
      const header = await erpHeader(percentageType.id_costcentertype_vr);
      assert.equal(header.utilizapercentual, true);
      assert.equal(header.id_situacaocadastro, 1);
      assert.deepEqual(await erpItems(header.id), [
        { centrocusto3: 1, id_loja: 9201, percentual: 60 }, { centrocusto3: 2, id_loja: 9202, percentual: 40 },
      ]);
      const notification = await system.prisma.notification.findFirstOrThrow({ where: { type: 'cost-center-type.created' }, include: { recipients: true } });
      assert.deepEqual(notification.data, { costCenterTypeId: percentageType.id });
      assert.deepEqual(notification.recipients.map(row => row.userId), [system.users.full.id]);
    });

    await t.test('participation mode keeps nullable percentages, zero in ERP and existing Boolean conversion', async () => {
      const created = await create(allocation('Participation', [
        { costCenterId: 9101, storeId: 9201, participation: false },
        { costCenterId: 9102, storeId: 9202, percentage: null, participation: 'false' },
      ], { activeStatus: false }));
      const stored = await system.prisma.costCenterTypeItem.findMany({ where: { costCenterTypeId: created.id }, orderBy: { id: 'asc' } });
      assert.deepEqual(stored.map(row => [row.percentage, row.participation]), [[null, false], [null, true]]);
      const header = await erpHeader(created.id_costcentertype_vr);
      assert.equal(header.utilizapercentual, false);
      assert.equal(header.id_situacaocadastro, 0);
      assert.deepEqual((await erpItems(header.id)).map(row => row.percentual), [0, 0]);
      const rounded = await create(allocation('Rounded total', [item(9101, 9201, 33.333), item(9102, 9202, 66.667)]));
      assert.equal((await erpItems(rounded.id_costcentertype_vr)).length, 2);
    });

    await t.test('invalid allocations fail before ERP mutation and malformed IDs keep their HTTP status', async () => {
      const count = await system.prisma.costCenterType.count();
      const erpCount = (await erp.client.query('SELECT count(*)::int AS count FROM tipocentrocusto')).rows[0].count;
      for (const items of [[], [item(0)], [item(9101, 0)], [item(9101, 9201, -1)], [item(9101, 9201, 99)],
        [item(9101.5)], [item(9101, 9201.5)], [item(true)], [item(9101, true)],
        [item(2147483648)], [item(9101, 2147483648)],
        [item(9101, 9201, 50), { costCenterId: 9102, storeId: 9202, participation: true }],
        [{ costCenterId: 9101, storeId: 9201, participation: null }]]) {
        await call('post', paths.create, { body: allocation('Invalid', items), status: 400 });
      }
      for (const [method, route] of [['get', paths.one], ['patch', paths.update], ['delete', paths.remove]]) {
        await call(method, route, { id: 'invalid', body: method === 'patch' ? {} : undefined, status: 400 });
      }
      await call('patch', paths.update, { id: 999999, body: {}, status: 404 });
      await call('delete', paths.remove, { id: 999999, status: 404 });
      assert.equal(await system.prisma.costCenterType.count(), count);
      assert.equal((await erp.client.query('SELECT count(*)::int AS count FROM tipocentrocusto')).rows[0].count, erpCount);
    });

    await t.test('PATCH replaces items atomically in PDT before ERP and rolls back local FK failures', async () => {
      const id = percentageType.id;
      const before = await system.prisma.costCenterType.findUniqueOrThrow({ where: { id }, include: { costCenterTypeItems: true } });
      await call('patch', paths.update, { id, role: 'editor', body: { description: 'Must roll back', costCenterTypeItems: [item(9101, 99999)] }, status: 400 });
      assert.deepEqual(await system.prisma.costCenterType.findUniqueOrThrow({ where: { id }, include: { costCenterTypeItems: true } }), before);
      assert.equal((await erpHeader(percentageType.id_costcentertype_vr)).descricao, 'Percentage');
      const changed = await call('patch', paths.update, { id, role: 'editor', body: { description: 'Replaced', activeStatus: null, costCenterTypeItems: [item(9102, 9201)] } });
      assert.equal(changed.activeStatus, null);
      assert.equal(changed.costCenterTypeItems, undefined);
      const stored = await system.prisma.costCenterTypeItem.findMany({ where: { costCenterTypeId: id } });
      assert.equal(stored.length, 1);
      assert.ok(!before.costCenterTypeItems.some(row => row.id === stored[0].id));
      assert.deepEqual(await erpItems(changed.id_costcentertype_vr), [{ centrocusto3: 2, id_loja: 9201, percentual: 100 }]);
      assert.equal((await erpHeader(changed.id_costcentertype_vr)).id_situacaocadastro, 1);
      assert.deepEqual(await call('patch', paths.update, { id, body: {} }), changed);
      assert.deepEqual(await call('patch', paths.update, { id, body: { costCenterTypeItems: null } }), changed);
      await call('patch', paths.update, { id, body: { costCenterTypeItems: [] }, status: 400 });
    });

    await t.test('legacy reads, empty lookup and local deletion preserve nullable fields and FK restrictions', async () => {
      const legacy = await system.prisma.costCenterType.create({ data: { description: 'Legacy', id_costcentertype_vr: 90,
        activeStatus: null, verified: false, useParticipationStore: false, useParticipationCostCenter: false, costCenterTypeItems: { create: {} } } });
      const list = await call('get', paths.list);
      assert.deepEqual(list.find(row => row.id === legacy.id).costCenterTypeItems.map(({ costCenterId, storeId, percentage, participation }) =>
        [costCenterId, storeId, percentage, participation]), [[null, null, null, null]]);
      assert.deepEqual(await call('get', paths.one, { id: legacy.id }), legacy);
      await call('get', paths.one, { id: 999999, empty: true });
      await call('delete', paths.remove, { id: legacy.id, role: 'deleter', status: 400 });
      assert.equal(await system.prisma.costCenterTypeItem.count({ where: { costCenterTypeId: legacy.id } }), 1);
      const empty = await system.prisma.costCenterType.create({ data: { description: 'Empty legacy', id_costcentertype_vr: 91,
        verified: false, useParticipationStore: false, useParticipationCostCenter: false } });
      assert.deepEqual(await call('delete', paths.remove, { id: empty.id, role: 'deleter' }), empty);
      assert.ok(await erpHeader(91));
      await call('get', paths.one, { id: empty.id, empty: true });
    });

    await t.test('a create FK failure leaves the ERP header and reusing its ID avoids a second header', async () => {
      await call('post', paths.create, { body: allocation('Orphan header', [item(9101, 99999)]), status: 400 });
      const header = (await erp.client.query('SELECT * FROM tipocentrocusto WHERE descricao = $1', ['Orphan header'])).rows[0];
      assert.ok(header);
      assert.equal(await system.prisma.costCenterType.count({ where: { id_costcentertype_vr: header.id } }), 0);
      assert.deepEqual(await erpItems(header.id), []);
      const repaired = await create(allocation('Reused header', [item()], { id_costcentertype_vr: header.id }));
      assert.equal(repaired.id_costcentertype_vr, header.id);
      assert.equal((await erpItems(header.id)).length, 1);
    });

    await t.test('a rejected POST item rolls back all ERP items and a PATCH can reconcile the saved PDT type', async () => {
      const items = [item(9101, 9201, 70), item(9102, 9202, 13), item(9101, 9202, 17)];
      await erp.client.query('ALTER TABLE centrocustoitem ADD CONSTRAINT synthetic_insert_failure CHECK (percentual <> 13)');
      let saved;
      try {
        await call('post', paths.create, { body: allocation('Interrupted ERP', items), status: 500 });
        saved = await system.prisma.costCenterType.findFirstOrThrow({ where: { description: 'Interrupted ERP' }, include: { costCenterTypeItems: true } });
        assert.equal(saved.costCenterTypeItems.length, 3);
        assert.deepEqual(await erpItems(saved.id_costcentertype_vr), []);
        await call('post', paths.create, { body: allocation('Rejected duplicate', items, { id_costcentertype_vr: saved.id_costcentertype_vr }), status: 409 });
        assert.equal((await erpHeader(saved.id_costcentertype_vr)).descricao, 'Interrupted ERP');
        assert.equal(await system.prisma.notification.count({ where: { data: { path: ['costCenterTypeId'], equals: saved.id } } }), 0);
      } finally { await erp.client.query('ALTER TABLE centrocustoitem DROP CONSTRAINT synthetic_insert_failure'); }
      await call('patch', paths.update, { id: saved.id, body: { costCenterTypeItems: items } });
      assert.deepEqual((await erpItems(saved.id_costcentertype_vr)).map(row => row.percentual), [70, 13, 17]);
      assert.equal(await system.prisma.costCenterType.count({ where: { id_costcentertype_vr: saved.id_costcentertype_vr } }), 1);
      assert.equal(await system.prisma.notification.count({ where: { data: { path: ['costCenterTypeId'], equals: saved.id } } }), 0);
    });

    await t.test('PATCH keeps the previous ERP header and complete list on failure, then retries the whole change', async () => {
      const saved = await create(allocation('Original participation', [
        { costCenterId: 9101, storeId: 9201, participation: true },
        { costCenterId: 9102, storeId: 9202, participation: false },
      ]));
      const vrId = saved.id_costcentertype_vr;
      const previous = await erpHeader(vrId);
      const previousItems = await erpItems(vrId);
      const body = { description: 'Updated percentage', activeStatus: false,
        costCenterTypeItems: [item(9102, 9201, 70), item(9101, 9202, 13), item(9102, 9202, 17)] };
      const before = await system.prisma.notification.count();
      await erp.client.query('ALTER TABLE centrocustoitem ADD CONSTRAINT reject_patch_item CHECK (percentual <> 13) NOT VALID');
      try {
        await call('patch', paths.update, { id: saved.id, body, status: 500 });
        const local = await system.prisma.costCenterType.findUniqueOrThrow({
          where: { id: saved.id }, include: { costCenterTypeItems: { orderBy: { id: 'asc' } } },
        });
        assert.equal(local.description, body.description);
        assert.equal(local.activeStatus, false);
        assert.deepEqual(local.costCenterTypeItems.map(row => row.percentage), [70, 13, 17]);
        assert.deepEqual(await erpHeader(vrId), previous);
        assert.deepEqual(await erpItems(vrId), previousItems);
      } finally {
        await erp.client.query('ALTER TABLE centrocustoitem DROP CONSTRAINT reject_patch_item');
      }
      await call('patch', paths.update, { id: saved.id, body });
      assert.deepEqual(await erpHeader(vrId), {
        ...previous, descricao: body.description, id_situacaocadastro: 0, utilizapercentual: true,
      });
      assert.deepEqual((await erpItems(vrId)).map(row => row.percentual), [70, 13, 17]);
      assert.equal(await system.prisma.notification.count(), before);
    });

    await t.test('POST reusing an ERP ID preserves the old header and items if the replacement fails at commit', async () => {
      const vrId = 100;
      await erp.client.query(`
        INSERT INTO centrocustoitem (id_centrocusto, centrocusto1, centrocusto2, centrocusto3, id_loja, percentual)
        VALUES (100, 1, 1, 1, 9201, 100);
        CREATE FUNCTION reject_type_commit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          RAISE EXCEPTION 'Synthetic commit rejection';
        END $$;
        CREATE CONSTRAINT TRIGGER reject_type_commit AFTER INSERT ON centrocustoitem
          DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
          WHEN (NEW.id_centrocusto = 100 AND NEW.percentual = 45) EXECUTE FUNCTION reject_type_commit();
      `);
      const previous = await erpHeader(vrId);
      const previousItems = await erpItems(vrId);
      const before = await system.prisma.notification.count();
      const body = allocation('Reused existing ERP', [item(9101, 9201, 55), item(9102, 9202, 45)],
        { id_costcentertype_vr: vrId, activeStatus: false });
      try {
        await call('post', paths.create, { body, status: 500 });
        assert.deepEqual(await erpHeader(vrId), previous);
        assert.deepEqual(await erpItems(vrId), previousItems);
        assert.equal(await system.prisma.notification.count(), before);
      } finally {
        await erp.client.query('DROP TRIGGER reject_type_commit ON centrocustoitem; DROP FUNCTION reject_type_commit()');
      }
      const local = await system.prisma.costCenterType.findUniqueOrThrow({ where: { id_costcentertype_vr: vrId } });
      await call('patch', paths.update, { id: local.id, body });
      assert.deepEqual((await erpItems(vrId)).map(row => row.percentual), [55, 45]);
      assert.equal((await erpHeader(vrId)).descricao, body.description);
      assert.equal(await system.prisma.notification.count(), before);
    });

    await t.test('a busy ID allocator returns 409 before writing a manual type', async () => {
      const key = ['pdt-connect:cost-center-types:next-id'];
      const { rows: [{ previous }] } = await erp.client.query('SELECT max(id) AS previous FROM tipocentrocusto');
      const before = await system.prisma.costCenterType.count();
      await erp.client.query('SELECT pg_advisory_lock(hashtext($1))', key);
      try {
        await call('post', paths.create, { body: allocation('Busy allocator'), status: 409 });
        assert.equal(await erpHeader(previous + 1), undefined);
        assert.equal(await system.prisma.costCenterType.count(), before);
      } finally {
        await erp.client.query('SELECT pg_advisory_unlock(hashtext($1))', key);
      }
    });

    await t.test('a busy manual write returns 409 before saving the PATCH but does not block local flags', async () => {
      const saved = await create(allocation('Busy manual type'));
      const vrId = saved.id_costcentertype_vr;
      const header = await erpHeader(vrId);
      const items = await erpItems(vrId);
      const key = ['pdt-connect:cost-center-types:write:' + vrId];
      await erp.client.query('SELECT pg_advisory_lock(hashtext($1))', key);
      try {
        const local = await call('patch', paths.update, { id: saved.id, body: { verified: true, costCenterTypeItems: null } });
        assert.deepEqual(local, { ...saved, verified: true });
        await call('patch', paths.update, { id: saved.id, status: 409, body: {
          description: 'Rejected edit', verified: false, costCenterTypeItems: [item(9102, 9202)],
        } });
        assert.deepEqual(await call('get', paths.one, { id: saved.id }), local);
        const savedItems = await system.prisma.costCenterTypeItem.findMany({ where: { costCenterTypeId: saved.id } });
        assert.deepEqual(savedItems.map(row => [row.costCenterId, row.storeId, row.percentage]), [[9101, 9201, 100]]);
        assert.deepEqual(await erpHeader(vrId), header);
        assert.deepEqual(await erpItems(vrId), items);
      } finally {
        await erp.client.query('SELECT pg_advisory_unlock(hashtext($1))', key);
      }
      await call('patch', paths.update, { id: saved.id, body: { activeStatus: false } });
      assert.equal((await erpHeader(vrId)).id_situacaocadastro, 0);
      assert.deepEqual(await erpItems(vrId), items);
    });

    await t.test('concurrent manual creations allocate distinct ERP headers and keep their own items', async () => {
      const { rows: [{ previous }] } = await erp.client.query('SELECT max(id) AS previous FROM tipocentrocusto');
      const [first, second] = await raceVrAllocation(erp, fixture.client,
        () => create(allocation('Concurrent first', [item(9101, 9201)])),
        () => create(allocation('Concurrent second', [item(9102, 9202)])),
      );
      assert.notEqual(first.id, second.id);
      assert.deepEqual([first.id_costcentertype_vr, second.id_costcentertype_vr].sort((a, b) => a - b),
        [previous + 1, previous + 2]);
      for (const [created, description, center, store] of [
        [first, 'Concurrent first', 1, 9201],
        [second, 'Concurrent second', 2, 9202],
      ]) {
        const vrId = created.id_costcentertype_vr;
        assert.equal((await erpHeader(vrId)).descricao, description);
        assert.deepEqual(await erpItems(vrId), [{ centrocusto3: center, id_loja: store, percentual: 100 }]);
        const local = await system.prisma.costCenterType.findUniqueOrThrow({
          where: { id_costcentertype_vr: vrId }, include: { costCenterTypeItems: true },
        });
        assert.equal(local.id, created.id);
        assert.equal(local.description, description);
        assert.deepEqual(local.costCenterTypeItems.map(row => [row.costCenterId, row.storeId, row.percentage]),
          [[9100 + center, store, 100]]);
      }
    });
    await t.test('concurrent PATCH requests serialize one type across PDT and ERP while another type can change', async () => {
      const target = await create(allocation('Original split', [item(9101, 9201, 75), item(9102, 9202, 25)]));
      const other = await create(allocation('Independent type'));
      const vrId = target.id_costcentertype_vr;
      assert.ok(Number.isSafeInteger(vrId));
      const originalHeader = await erpHeader(vrId);
      const originalItems = await erpItems(vrId);
      const first = { description: 'First edit', activeStatus: false,
        costCenterTypeItems: [item(9102, 9201, 39), item(9101, 9202, 61)] };
      const second = { description: 'Second edit', activeStatus: true,
        costCenterTypeItems: [item(9101, 9202, 58), item(9102, 9201, 42)] };
      const readLocal = () => system.prisma.costCenterType.findUniqueOrThrow({
        where: { id: target.id },
        select: { description: true, activeStatus: true, costCenterTypeItems: {
          orderBy: { id: 'asc' }, select: { costCenterId: true, storeId: true, percentage: true },
        } },
      });
      const pending = [];
      await erp.client.query(`
        CREATE FUNCTION pause_rateio_insert() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          PERFORM pg_advisory_xact_lock(780158);
          RETURN NEW;
        END $$;
        CREATE TRIGGER pause_rateio BEFORE INSERT ON centrocustoitem
          FOR EACH ROW WHEN (NEW.id_centrocusto = ${vrId} AND NEW.percentual = 61)
          EXECUTE FUNCTION pause_rateio_insert();
      `);
      try {
        await erp.client.query('SELECT pg_advisory_lock(780158)');
        for (const body of [first, second]) {
          const request = call('patch', paths.update, { id: target.id, role: 'editor', body });
          pending.push(request);
          request.catch(() => {});
          await waitForBlockedRuntimeTransactions(fixture.client, pending.length, erp.database);
        }
        // The fixture connection is independent of the API writer paused at its second INSERT.
        assert.deepEqual(await erpHeader(vrId), originalHeader);
        assert.deepEqual(await erpItems(vrId), originalItems);
        assert.deepEqual(await readLocal(), first);
        await call('patch', paths.update, { id: other.id, body: { costCenterTypeItems: [item(9102, 9202)] } });
        assert.deepEqual(await erpItems(other.id_costcentertype_vr), [{ centrocusto3: 2, id_loja: 9202, percentual: 100 }]);
      } finally {
        await erp.client.query('SELECT pg_advisory_unlock(780158)');
        await Promise.allSettled(pending);
        await erp.client.query('DROP TRIGGER pause_rateio ON centrocustoitem; DROP FUNCTION pause_rateio_insert()');
      }
      assert.deepEqual((await Promise.all(pending)).map(row => row.description), [first.description, second.description]);
      assert.deepEqual(await readLocal(), second);
      assert.deepEqual(await erpHeader(vrId), { ...originalHeader, descricao: second.description, id_situacaocadastro: 1 });
      assert.deepEqual(await erpItems(vrId), [
        { centrocusto3: 1, id_loja: 9202, percentual: 58 }, { centrocusto3: 2, id_loja: 9201, percentual: 42 },
      ]);
    });
    const keyedPost = (key, body, status = 201, role = 'creator') => call('post', paths.create, { key, body, status, role });
    const pendingNotice = requestId => system.prisma.pendingCostCenterTypeNotification.findUnique({
      where: { requestId }, select: { costCenterTypeId: true },
    });
    const receipt = async key => (await erp.client.query(`
      SELECT user_id, vr_type_id, pdt_started_at, pdt_type_id, created_at
      FROM pdtconnect.manual_cost_center_type_receipts WHERE request_id = $1
    `, [key])).rows[0];
    const headerIds = async description => (await erp.client.query(
      'SELECT id FROM tipocentrocusto WHERE descricao = $1', [description],
    )).rows.map(row => row.id);
    const savedState = async (id, vrId) => ({
      local: await system.prisma.costCenterType.findUniqueOrThrow({
        where: { id }, include: { costCenterTypeItems: { orderBy: { id: 'asc' } } },
      }),
      header: await erpHeader(vrId),
      items: (await erp.client.query('SELECT * FROM centrocustoitem WHERE id_centrocusto = $1 ORDER BY id', [vrId])).rows,
      notifications: await system.prisma.notification.findMany({
        where: { type: 'cost-center-type.created', data: { path: ['costCenterTypeId'], equals: id } }, select: { id: true },
      }),
    });

    const mixedCenters = () => [item(9101, 9201, 60), item(9103, 9202, 40)];
    const removeMapping = () => erp.client.query('DELETE FROM centrocusto WHERE id = 9103');

    await t.test('POST with automatic or explicit ID rejects an unmapped center before changing either database', async () => {
      await erp.client.query(`
        INSERT INTO tipocentrocusto VALUES (92, 'Reusable ERP type', 1, 1, true);
        INSERT INTO centrocustoitem (id_centrocusto, centrocusto1, centrocusto2, centrocusto3, id_loja, percentual)
          VALUES (92, 1, 1, 2, 9202, 100);
      `);
      const original = await erpHeader(92);
      const items = await erpItems(92);
      const notifications = await system.prisma.notification.count();
      for (const overrides of [{}, { id_costcentertype_vr: 92 }]) {
        const body = allocation('Missing ERP center', mixedCenters(), overrides);
        const error = await call('post', paths.create, { body, status: 409 });
        assert.match(error.message, /nível 3/i);
        assert.deepEqual(await headerIds(body.description), []);
        assert.equal(await system.prisma.costCenterType.count({ where: { description: body.description } }), 0);
        assert.equal(await system.prisma.notification.count(), notifications);
        assert.deepEqual(await erpHeader(92), original);
        assert.deepEqual(await erpItems(92), items);
      }
    });

    await t.test('PATCH refuses the entire replacement when one center is missing from the ERP', async () => {
      const { id, id_costcentertype_vr: vrId } = await create(allocation('Original mapped type'));
      const before = await savedState(id, vrId);
      const error = await call('patch', paths.update, { id, role: 'editor', status: 409,
        body: { description: 'Rejected replacement', activeStatus: false, costCenterTypeItems: mixedCenters() } });
      assert.match(error.message, /nível 3/i);
      assert.deepEqual(await savedState(id, vrId), before);
    });

    await t.test('a missing ERP hierarchy blocks participation items but not a PATCH without replacement', async () => {
      const body = allocation('Incomplete hierarchy', [
        { costCenterId: 9101, storeId: 9201, participation: true },
        { costCenterId: 9102, storeId: 9202, participation: false },
      ]);
      const { id, id_costcentertype_vr: vrId } = await create(body);
      const items = await erpItems(vrId);
      await erp.client.query('ALTER TABLE centrocusto ALTER COLUMN centrocusto2 DROP NOT NULL');
      try {
        await erp.client.query('UPDATE centrocusto SET centrocusto2 = NULL WHERE id = 9102');
        const error = await call('patch', paths.update, { id, body, status: 409 });
        assert.match(error.message, /item 2.*nível 3/i);
        await call('patch', paths.update, { id, body: { activeStatus: false, costCenterTypeItems: null } });
        assert.equal((await erpHeader(vrId)).id_situacaocadastro, 0);
        assert.deepEqual(await erpItems(vrId), items);
      } finally {
        await erp.client.query('UPDATE centrocusto SET centrocusto2 = 1 WHERE id = 9102');
        await erp.client.query('ALTER TABLE centrocusto ALTER COLUMN centrocusto2 SET NOT NULL');
      }
    });

    await t.test('keyed POST rejects the wrong ERP level before reservation, retries and replays without a new lookup', async () => {
      const key = randomUUID();
      const body = allocation('Wrong ERP level', mixedCenters());
      const notifications = await system.prisma.notification.count();
      await erp.client.query('INSERT INTO centrocusto VALUES (9103, 1, 1, 3, 2)');
      let created;
      try {
        const error = await keyedPost(key, body, 409);
        assert.match(error.message, /nível 3/i);
        assert.equal(await receipt(key), undefined);
        assert.deepEqual(await headerIds(body.description), []);
        assert.equal(await system.prisma.costCenterType.count({ where: { description: body.description } }), 0);
        assert.equal(await system.prisma.notification.count(), notifications);
        await erp.client.query('UPDATE centrocusto SET nivel = 3 WHERE id = 9103');
        created = await keyedPost(key, body);
      } finally {
        await removeMapping();
      }
      const { id, id_costcentertype_vr: vrId } = created;
      const before = await savedState(id, vrId);
      assert.deepEqual(before.items.map(row => [row.centrocusto3, row.percentual]), [[1, 60], [3, 40]]);
      assert.equal(before.notifications.length, 1);
      assert.equal((await receipt(key)).pdt_type_id, id);
      assert.deepEqual(await keyedPost(key, body), created);
      assert.deepEqual(await savedState(id, vrId), before);
      assert.deepEqual(await headerIds(body.description), [vrId]);
    });

    for (const method of ['POST', 'PATCH']) {
      await t.test(`${method} preserves the complete ERP state if a mapping disappears after the PDT commit`, async ctx => {
        const target = method === 'PATCH' ? await create(allocation('Before mapping loss')) : null;
        const before = target && await savedState(target.id, target.id_costcentertype_vr);
        const key = randomUUID();
        const body = allocation('Mapping removed during ' + method, mixedCenters(), { activeStatus: false });
        const pg = system.app.get(PgService);
        const transaction = pg.transaction.bind(pg);
        await erp.client.query('INSERT INTO centrocusto VALUES (9103, 1, 1, 3, 3)');
        let local;
        const concurrent = ctx.mock.method(pg, 'transaction', async (...args) => {
          // Remove the second mapping only once the independent PDT reader sees the new version.
          if (!local) {
            local = await system.prisma.costCenterType.findFirst({ where: { description: body.description } });
            if (local) await removeMapping();
          }
          return transaction(...args);
        });
        try {
          const error = target
            ? await call('patch', paths.update, { id: target.id, body, status: 409 })
            : await keyedPost(key, body, 409);
          assert.match(error.message, /PDT foi salvo.*item 2.*nível 3/i);
        } finally {
          concurrent.mock.restore();
          await removeMapping();
        }
        const { id, id_costcentertype_vr: vrId } = local;
        const after = await savedState(id, vrId);
        assert.equal(after.local.description, body.description);
        assert.equal(after.local.activeStatus, false);
        assert.deepEqual(after.local.costCenterTypeItems.map(row => [row.costCenterId, row.percentage]), [[9101, 60], [9103, 40]]);
        assert.deepEqual(after.items, before?.items ?? []);
        assert.deepEqual(after.notifications, before?.notifications ?? []);
        if (target) {
          assert.deepEqual(after.header, before.header);
        } else {
          assert.equal(after.header.descricao, body.description);
          const pending = await receipt(key);
          assert.equal(pending.vr_type_id, vrId);
          assert.ok(pending.pdt_started_at instanceof Date);
          assert.equal(pending.pdt_type_id, null);
        }
      });
    }

    await t.test('PATCH rejects changing the ERP link and synchronizing either header or items together', async () => {
      const { id, id_costcentertype_vr: vrId } = await create(allocation('Split destinations'));
      const before = await savedState(id, vrId);
      const target = await erpHeader(91);
      for (const change of [
        { costCenterTypeItems: [item(9102, 9202)] }, { description: 'Wrong target' },
        { description: '' }, { activeStatus: false }, { activeStatus: null },
      ]) {
        await call('patch', paths.update, { id, role: 'editor', status: 409,
          body: { id_costcentertype_vr: 91, verified: true, ...change } });
        assert.deepEqual(await savedState(id, vrId), before);
        assert.deepEqual(await erpHeader(91), target);
        assert.deepEqual(await erpItems(91), []);
      }
    });

    await t.test('PATCH compares the link seen by the editor without using it as a new ERP destination', async () => {
      const { id, id_costcentertype_vr: vrId } = await create(allocation('Open editor'));
      const edit = { activeStatus: false, costCenterTypeItems: [item(9102, 9202)] };
      const before = await savedState(id, vrId);
      for (const expectedVrTypeId of [null, 1.5, 'invalid', true]) {
        await call('patch', paths.update, { id, status: 400, body: { ...edit, expectedVrTypeId } });
      }
      for (const id_costcentertype_vr of [null, 0, 1.5, true, 2147483648]) {
        await call('patch', paths.update, { id, status: 400, body: { id_costcentertype_vr } });
      }
      assert.deepEqual(await savedState(id, vrId), before);
      const target = await erpHeader(91);
      const moved = await call('patch', paths.update, { id, role: 'editor',
        body: { expectedVrTypeId: vrId, id_costcentertype_vr: '91', verified: true, costCenterTypeItems: null } });
      assert.equal(moved.id_costcentertype_vr, 91);
      assert.equal(moved.verified, true);
      assert.equal('expectedVrTypeId' in moved, false);
      const linked = await savedState(id, 91);
      assert.deepEqual(linked.header, target);
      assert.deepEqual(linked.items, []);
      assert.deepEqual(linked.local.costCenterTypeItems, before.local.costCenterTypeItems);
      for (const change of [edit, { verified: false }, { id_costcentertype_vr: vrId }]) {
        await call('patch', paths.update, { id, role: 'editor', status: 409, body: { ...change, expectedVrTypeId: vrId } });
      }
      assert.deepEqual(await savedState(id, 91), linked);
      await call('patch', paths.update, { id, role: 'editor', body: { ...edit, expectedVrTypeId: 91, id_costcentertype_vr: 91 } });
      assert.deepEqual(await erpItems(91), [{ centrocusto3: 2, id_loja: 9202, percentual: 100 }]);
      assert.equal((await erpHeader(91)).id_situacaocadastro, 0);
      const original = await savedState(id, vrId);
      assert.deepEqual(original.items, before.items);
      assert.deepEqual(original.header, before.header);
    });

    await t.test('concurrent PATCH rejects a waiting legacy edit after the preceding PATCH changes the ERP link', async () => {
      const { id, id_costcentertype_vr: vrId } = await create(allocation('Waiting editor'));
      const before = await savedState(id, vrId);
      const key = ['pdt-connect:cost-center-types:write:' + vrId];
      const pending = [];
      await erp.client.query('SELECT pg_advisory_lock(hashtext($1))', key);
      try {
        for (const [body, status] of [
          [{ id_costcentertype_vr: 9801 }, 200],
          [{ description: 'Stale edit', costCenterTypeItems: [item(9102, 9202)] }, 409],
          [{ id_costcentertype_vr: vrId, verified: true }, 409],
        ]) {
          const request = call('patch', paths.update, { id, role: 'editor', body, status });
          pending.push(request);
          request.catch(() => {});
          await waitForBlockedRuntimeTransactions(fixture.client, pending.length, erp.database);
        }
        assert.deepEqual(await savedState(id, vrId), before);
      } finally {
        await erp.client.query('SELECT pg_advisory_unlock(hashtext($1))', key);
        await Promise.allSettled(pending);
      }
      await Promise.all(pending);
      assert.deepEqual(await savedState(id, vrId), {
        ...before, local: { ...before.local, id_costcentertype_vr: 9801 },
      });
      assert.deepEqual(await erpItems(9801), []);
    });

    await t.test('keyed POST enforces JWT, creation permission, UUID v4 and automatic ERP IDs before writing', async () => {
      const key = randomUUID();
      const body = allocation('Invalid keyed creation');
      await keyedPost(key, body, 401, null);
      await keyedPost(key, body, 403, 'reader');
      await keyedPost('not-a-uuid', body, 400);
      await keyedPost('11111111-1111-1111-8111-111111111111', body, 400);
      const existing = await erpHeader(90);
      await keyedPost(key, { ...body, id_costcentertype_vr: 90 }, 400);
      assert.deepEqual(await erpHeader(90), existing);
      assert.equal(await receipt(key), undefined);
      assert.deepEqual(await headerIds(body.description), []);
      assert.equal(await system.prisma.costCenterType.count({ where: { description: body.description } }), 0);
    });

    await t.test('concurrent keyed POST and replay use the same type, items and notification without reverting a PATCH', async () => {
      const key = randomUUID();
      const body = allocation('Concurrent keyed creation', [item(9101, 9201, 65), item(9102, 9202, 35)]);
      const send = () => keyedPost(key, body);
      const [created, repeated] = await raceVrAllocation(erp, fixture.client, send, send);
      assert.deepEqual(repeated, created);
      const { id, id_costcentertype_vr: vrId } = created;
      const completed = await receipt(key);
      assert.equal(completed.user_id, system.users.creator.id);
      assert.equal(completed.vr_type_id, vrId);
      assert.equal(completed.pdt_type_id, id);
      const before = await savedState(id, vrId);
      assert.equal(before.notifications.length, 1);
      assert.deepEqual(before.items.map(row => row.percentual), [65, 35]);
      await bootstrapErp();
      assert.deepEqual(await receipt(key), completed);
      assert.deepEqual(await send(), created);
      assert.deepEqual(await keyedPost(key, { activeStatus: null, ...body, codcencus_sankhya: null }), created);
      await keyedPost(key, { ...body, costCenterTypeItems: [...body.costCenterTypeItems].reverse() }, 409);
      await keyedPost(key, { ...body, costCenterTypeItems: [item()] }, 409);
      await keyedPost(key, body, 409, 'full');
      assert.deepEqual(await headerIds(body.description), [vrId]);
      assert.deepEqual(await savedState(id, vrId), before);
      await call('patch', paths.update, { id, body: { costCenterTypeItems: [item(9102, 9202)] } });
      const edited = await savedState(id, vrId);
      assert.deepEqual(edited.items.map(row => row.percentual), [100]);
      await keyedPost(key, body, 409);
      assert.deepEqual(await savedState(id, vrId), edited);
      assert.deepEqual(await headerIds(body.description), [vrId]);
    });

    for (const failure of ['lost ERP commit response', 'rejected notification commit']) {
      await t.test(`concurrent keyed POST retries recover one notification and SSE after a ${failure}`, async ctx => {
        const key = randomUUID();
        const body = allocation('Recover after ' + failure, [item(9102, 9202)]);
        const stream = await notificationStream('http://127.0.0.1:' + server.address().port, tokens.full);
        ctx.after(() => stream.close());
        const remove = id => http.delete('/api/notifications/' + id).auth(tokens.full, { type: 'bearer' });
        // Deleting a nonexistent link emits an ordered marker without altering the inbox.
        const createdIds = async marker => {
          await remove(marker).expect(200, { count: 0 });
          await stream.waitFor('notification.deleted', data => data.notificationId === marker);
          return stream.events.filter(event => event.type === 'notification.created').map(event => event.data.notificationId);
        };
        if (failure === 'lost ERP commit response') {
          const pg = system.app.get(PgService);
          const transaction = pg.transaction.bind(pg);
          const interrupted = ctx.mock.method(pg, 'transaction', async (...args) => {
            const result = await transaction(...args);
            if ((await receipt(key))?.pdt_type_id != null) throw new Error('Synthetic lost item confirmation');
            return result;
          });
          try { await keyedPost(key, body, 500); }
          finally { interrupted.mock.restore(); }
        } else {
          const restore = await rejectNotificationCommits(fixture.client);
          try {
            const error = await keyedPost(key, body, 500);
            assert.match(error.message, /rateio foi salvo.*mesmos dados/i);
          } finally {
            await restore();
          }
        }

        const completed = await receipt(key);
        const { pdt_type_id: id, vr_type_id: vrId } = completed;
        assert.deepEqual(await pendingNotice(key), { costCenterTypeId: id });
        const before = await savedState(id, vrId);
        assert.equal(before.local.description, body.description);
        assert.equal(before.header.descricao, body.description);
        assert.deepEqual(before.local.costCenterTypeItems.map(row => row.costCenterId), [9102]);
        assert.deepEqual(before.items.map(row => [row.centrocusto3, row.id_loja, row.percentual]), [[2, 9202, 100]]);
        assert.deepEqual(before.notifications, []);
        await keyedPost(key, body, 409, 'full');
        await keyedPost(key, { ...body, verified: true }, 409);
        assert.deepEqual(await savedState(id, vrId), before);
        assert.deepEqual(await createdIds(-1), []);
        assert.deepEqual(await pendingNotice(key), { costCenterTypeId: id });

        const lock = ['pdt-connect:cost-center-types:write:' + vrId];
        await erp.client.query('SELECT pg_advisory_lock(hashtext($1))', lock);
        const retries = [keyedPost(key, body), keyedPost(key, body)];
        const settled = Promise.allSettled(retries);
        try {
          await waitForBlockedRuntimeTransactions(fixture.client, 2, erp.database);
        } finally {
          await erp.client.query('SELECT pg_advisory_unlock(hashtext($1))', lock);
          await settled;
        }
        const [first, second] = await Promise.all(retries);
        assert.equal(await pendingNotice(key), null);
        assert.equal('pendingNotification' in first, false);
        assert.deepEqual(first, second);
        assert.equal(first.id, id);
        const recovered = await savedState(id, vrId);
        assert.equal(recovered.notifications.length, 1);
        assert.deepEqual(recovered, { ...before, notifications: recovered.notifications });
        const notificationId = recovered.notifications[0].id;
        const recipients = () => system.prisma.notificationRecipient.findMany({ where: { notificationId }, select: { userId: true } });
        assert.deepEqual(await recipients(), [{ userId: system.users.full.id }]);
        assert.deepEqual(await createdIds(-2), [notificationId]);
        await remove(notificationId).expect(200, { count: 1 });
        assert.deepEqual(await keyedPost(key, body), first);
        assert.deepEqual(await recipients(), []);
        assert.deepEqual(await createdIds(-3), [notificationId]);
        assert.deepEqual(await savedState(id, vrId), recovered);
        assert.deepEqual(await receipt(key), completed);
        assert.deepEqual(await headerIds(body.description), [vrId]);
      });
    }

    await t.test('keyed POST does not redispatch a persisted notification after a crash before SSE', async ctx => {
      const key = randomUUID();
      const body = allocation('Interrupted dispatch');
      const service = system.app.get(NotificationsService);
      const dispatch = ctx.mock.method(service, 'dispatchCreated', () => {
        throw new Error('Synthetic interruption after the inbox commit');
      });
      try {
        await keyedPost(key, body, 500);
        const { pdt_type_id: id, vr_type_id: vrId } = await receipt(key);
        const before = await savedState(id, vrId);
        assert.equal(before.notifications.length, 1);
        assert.equal(await pendingNotice(key), null);
        assert.equal((await keyedPost(key, body)).id, id);
        assert.equal(dispatch.mock.callCount(), 1);
        assert.deepEqual(await savedState(id, vrId), before);
        assert.ok(await system.prisma.notificationRecipient.findUnique({
          where: { notificationId_userId: { notificationId: before.notifications[0].id, userId: system.users.full.id } },
        }));
      } finally {
        dispatch.mock.restore();
      }
    });

    await t.test('a keyed POST without recipients consumes the notice even if someone opts in later', async () => {
      const key = randomUUID();
      const body = allocation('No subscribers');
      const where = { id: system.users.full.id };
      await system.prisma.user.update({ where, data: { notifyCostCenterType: false } });
      let created;
      try {
        created = await keyedPost(key, body);
      } finally {
        await system.prisma.user.update({ where, data: { notifyCostCenterType: true } });
      }
      assert.equal(await pendingNotice(key), null);
      assert.deepEqual(await keyedPost(key, body), created);
      assert.deepEqual((await savedState(created.id, created.id_costcentertype_vr)).notifications, []);
    });

    await t.test('keyed POST rolls back local creation if the notification intent cannot be recorded', async () => {
      const key = randomUUID();
      const body = allocation('Rejected notification intent');
      await fixture.client.query('REVOKE INSERT ON "PendingCostCenterTypeNotification" FROM pdt_runtime');
      try {
        await keyedPost(key, body, 500);
      } finally {
        await fixture.client.query('GRANT INSERT ON "PendingCostCenterTypeNotification" TO pdt_runtime');
      }
      assert.equal(await pendingNotice(key), null);
      const pending = await receipt(key);
      assert.ok(pending.pdt_started_at instanceof Date);
      assert.equal(pending.pdt_type_id, null);
      assert.equal(await system.prisma.costCenterType.findUnique({ where: { id_costcentertype_vr: pending.vr_type_id } }), null);
      assert.deepEqual(await erpItems(pending.vr_type_id), []);
    });

    await t.test('keyed POST resumes the original ERP header after a lost commit response before PDT creation', async ctx => {
      const key = randomUUID();
      const body = allocation('Lost keyed confirmation', [item(9102, 9202)]);
      const pg = system.app.get(PgService);
      const transaction = pg.transaction.bind(pg);
      const interrupted = ctx.mock.method(pg, 'transaction', async (...args) => {
        const result = await transaction(...args);
        // Only interrupt after the independent ERP connection sees the new pending receipt.
        if ((await receipt(key))?.pdt_type_id === null) throw new Error('Synthetic lost ERP confirmation');
        return result;
      });
      try {
        await keyedPost(key, body, 500);
      } finally {
        interrupted.mock.restore();
      }
      const pending = await receipt(key);
      const vrId = pending.vr_type_id;
      assert.equal(pending.pdt_started_at, null);
      assert.equal(pending.pdt_type_id, null);
      const header = await erpHeader(vrId);
      assert.equal(header.descricao, body.description);
      assert.deepEqual(await erpItems(vrId), []);
      assert.equal(await system.prisma.costCenterType.findUnique({ where: { id_costcentertype_vr: vrId } }), null);
      await bootstrapErp();
      assert.deepEqual(await receipt(key), pending);
      await erp.client.query('UPDATE centrocusto SET nivel = 2 WHERE id = 9102');
      try {
        const error = await keyedPost(key, body, 409);
        assert.match(error.message, /nível 3/i);
        assert.deepEqual(await receipt(key), pending);
        assert.equal(await system.prisma.costCenterType.findUnique({ where: { id_costcentertype_vr: vrId } }), null);
      } finally {
        await erp.client.query('UPDATE centrocusto SET nivel = 3 WHERE id = 9102');
      }
      const created = await keyedPost(key, body);
      assert.equal(created.id_costcentertype_vr, vrId);
      const completed = await receipt(key);
      assert.ok(completed.pdt_started_at instanceof Date);
      assert.deepEqual(completed, { ...pending, pdt_started_at: completed.pdt_started_at, pdt_type_id: created.id });
      assert.deepEqual(await headerIds(body.description), [vrId]);
      const after = await savedState(created.id, vrId);
      assert.deepEqual(after.header, header);
      assert.deepEqual(after.items.map(row => [row.centrocusto3, row.id_loja, row.percentual]), [[2, 9202, 100]]);
      assert.equal(after.notifications.length, 1);
    });

    await t.test('keyed POST refuses to replay a pending receipt after PDT committed and ERP rejected an item', async () => {
      const key = randomUUID();
      const body = allocation('Pending keyed creation', [item(9101, 9201, 53), item(9102, 9202, 47)]);
      await erp.client.query('ALTER TABLE centrocustoitem ADD CONSTRAINT reject_keyed_item CHECK (percentual <> 47) NOT VALID');
      try {
        await keyedPost(key, body, 500);
      } finally {
        await erp.client.query('ALTER TABLE centrocustoitem DROP CONSTRAINT reject_keyed_item');
      }
      const pending = await receipt(key);
      const vrId = pending.vr_type_id;
      assert.ok(pending.pdt_started_at instanceof Date);
      assert.equal(pending.pdt_type_id, null);
      const { id } = await system.prisma.costCenterType.findUniqueOrThrow({ where: { id_costcentertype_vr: vrId } });
      const before = await savedState(id, vrId);
      assert.deepEqual(before.local.costCenterTypeItems.map(row => row.percentage), [53, 47]);
      assert.deepEqual(await pendingNotice(key), { costCenterTypeId: id });
      assert.deepEqual(before.items, []);
      assert.deepEqual(before.notifications, []);
      await keyedPost(key, body, 409);
      assert.deepEqual(await savedState(id, vrId), before);
      assert.deepEqual(await receipt(key), pending);
      assert.deepEqual(await headerIds(body.description), [vrId]);
      await call('patch', paths.update, { id, role: 'editor', body: { id_costcentertype_vr: 9901 } });
      assert.equal(await system.prisma.costCenterType.findUnique({ where: { id_costcentertype_vr: vrId } }), null);
      await keyedPost(key, body, 409);
      assert.deepEqual(await erpItems(vrId), []);
      assert.equal(await system.prisma.costCenterType.count({ where: { description: body.description } }), 1);
    });

    await t.test('keyed POST preserves items written by the ERP after PDT creation', async ctx => {
      const key = randomUUID();
      const body = allocation('External ERP item');
      const pg = system.app.get(PgService);
      const transaction = pg.transaction.bind(pg);
      let local;
      const concurrent = ctx.mock.method(pg, 'transaction', async (...args) => {
        const pending = await receipt(key);
        if (pending && !local) {
          local = await system.prisma.costCenterType.findUnique({ where: { id_costcentertype_vr: pending.vr_type_id } });
          if (!local) return transaction(...args);
          await erp.client.query(`
            INSERT INTO centrocustoitem (id_centrocusto, centrocusto1, centrocusto2, centrocusto3, id_loja, percentual)
            VALUES ($1, 1, 1, 2, 9202, 99)
          `, [pending.vr_type_id]);
        }
        return transaction(...args);
      });
      try {
        await keyedPost(key, body, 409);
      } finally {
        concurrent.mock.restore();
      }
      const vrId = local.id_costcentertype_vr;
      await keyedPost(key, body, 409);
      assert.deepEqual(await erpItems(vrId), [{ centrocusto3: 2, id_loja: 9202, percentual: 99 }]);
      assert.equal((await receipt(key)).pdt_type_id, null);
      assert.deepEqual((await savedState(local.id, vrId)).notifications, []);
    });

    await t.test('keyed POST rolls back ERP items if it cannot complete the receipt', async () => {
      const key = randomUUID();
      const body = allocation('Receipt confirmation denied');
      await erp.client.query('REVOKE UPDATE (pdt_type_id) ON pdtconnect.manual_cost_center_type_receipts FROM pdt_runtime');
      try {
        await keyedPost(key, body, 500);
      } finally {
        await erp.client.query('GRANT UPDATE (pdt_type_id) ON pdtconnect.manual_cost_center_type_receipts TO pdt_runtime');
      }
      const pending = await receipt(key);
      assert.ok(pending.pdt_started_at instanceof Date);
      assert.equal(pending.pdt_type_id, null);
      const vrId = pending.vr_type_id;
      const { id } = await system.prisma.costCenterType.findUniqueOrThrow({ where: { id_costcentertype_vr: vrId } });
      const state = await savedState(id, vrId);
      assert.deepEqual(state.items, []);
      assert.deepEqual(state.notifications, []);
      await keyedPost(key, body, 409);
      assert.deepEqual(await savedState(id, vrId), state);
    });

    await t.test('keyed POST fails before allocating when receipts are unavailable while legacy POST still works', async () => {
      const body = allocation('Receipt storage unavailable');
      await erp.client.query('ALTER TABLE pdtconnect.manual_cost_center_type_receipts RENAME TO unavailable_receipts');
      try {
        await keyedPost(randomUUID(), body, 500);
        assert.deepEqual(await headerIds(body.description), []);
        assert.equal(await system.prisma.costCenterType.count({ where: { description: body.description } }), 0);
        const created = await create(body);
        assert.deepEqual(await headerIds(body.description), [created.id_costcentertype_vr]);
      } finally {
        await erp.client.query('ALTER TABLE pdtconnect.unavailable_receipts RENAME TO manual_cost_center_type_receipts');
      }
    });
  });
});
