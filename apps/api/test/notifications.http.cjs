const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { notificationStream } = require('./support/notification-stream.cjs');
const { notificationsOpenApi } = require('../scripts/notifications-openapi.cjs');
const { NotificationsController } = require('../src/notifications/notifications.controller');
const { NotificationsService } = require('../src/notifications/notifications.service');
const { EmailService } = require('../src/email/email.service');
const { ParametersService } = require('../src/config/parameters/parameters.service');

test('notifications preserve scoped inboxes, nested writes and actual SSE delivery', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({ controllers: [NotificationsController],
        providers: [NotificationsService, EmailService, ParametersService],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['owner', 'other', 'inactive']);
          const definition = await prisma.parameterDefinition.upsert({ where: { code: 'NOTIFICACOES_EMAIL_ATIVADO' }, update: { type: 'BOOL', scope: 'GLOBAL' },
            create: { code: 'NOTIFICACOES_EMAIL_ATIVADO', type: 'BOOL', scope: 'GLOBAL', description: 'Synthetic disabled e-mail' } });
          await prisma.parameterValue.upsert({ where: { definitionId_tenantKey: { definitionId: definition.id, tenantKey: 'GLOBAL' } }, update: { value: 'false' },
            create: { definitionId: definition.id, tenantKey: 'GLOBAL', value: 'false' } });
          return result;
        },
      });
      const channels = [];
      try {
        const { prisma, users } = system;
        await system.app.listen(0, '127.0.0.1');
        const server = system.app.getHttpServer(), origin = 'http://127.0.0.1:' + server.address().port;
        const http = request(server), validate = responseContract(await notificationsOpenApi());
        const root = '/api/notifications', inbox = root + '/me', stream = root + '/stream';
        const item = root + '/{notificationId}', read = item + '/read', all = root + '/me/read-all';
        const tokens = {};
        for (const role of ['owner', 'other']) tokens[role] = (await http.post('/api/auth/login').send({ email: users[role].email, password: system.password }).expect(201)).body.accessToken;
        const call = async (method, route, { role = 'owner', id = 2147483647, body, query, status = method === 'post' ? 201 : 200 } = {}) => {
          const operation = http[method](route.replace('{notificationId}', encodeURIComponent(id)));
          if (role) operation.auth(tokens[role], { type: 'bearer' });
          if (body !== undefined) operation.send(body);
          if (query) operation.query(query);
          const response = await operation.expect(status); validate(method, route, response); return response.body;
        };
        const create = (body = {}, options = {}) => call('post', root, { body: { type: 'synthetic', title: 'Synthetic title', message: 'Synthetic message', userIds: [users.owner.id], ...body }, ...options });
        t.beforeEach(async () => { await prisma.notificationRecipient.deleteMany(); await prisma.notification.deleteMany(); });

        await t.test('all six operations require an active JWT before validation and mutation', async () => {
          for (const [method, route] of [['post', root], ['get', inbox], ['get', stream], ['patch', read], ['patch', all], ['delete', item]]) {
            await call(method, route, { role: null, status: 401 });
            const response = await http[method](route.replace('{notificationId}', '1')).auth('synthetic-invalid-token', { type: 'bearer' }).expect(401);
            validate(method, route, response);
          }
          await prisma.user.update({ where: { id: users.owner.id }, data: { activeStatus: false } });
          try { await call('get', inbox, { status: 401 }); }
          finally { await prisma.user.update({ where: { id: users.owner.id }, data: { activeStatus: true } }); }
          assert.equal(await prisma.notification.count(), 0);
        });

        await t.test('any authenticated caller can create chosen recipients, including inactive users and no recipients', async () => {
          const created = await create({ userIds: [users.other.id, users.inactive.id], id: 1, ignored: true });
          assert.deepEqual(created.recipients.map(row => row.userId).sort(), [users.other.id, users.inactive.id].sort());
          assert.equal(created.data, null); assert.equal(created.recipients[0].readAt, null);
          assert.equal((await call('get', inbox)).total, 0);
          assert.equal((await call('get', inbox, { role: 'other' })).total, 1);
          const empty = await create({ type: '', title: '', message: '', userIds: [] });
          assert.deepEqual(empty.recipients, []); assert.equal(await prisma.notification.count(), 2);
        });

        await t.test('data retains JSON shapes while DTO, FK and unique failures roll back the whole nested creation', async () => {
          for (const data of [null, { nested: [1, true] }, [1, null], 'text', 7, true]) assert.deepEqual((await create({ data })).data, data);
          const before = [await prisma.notification.count(), await prisma.notificationRecipient.count()];
          for (const body of [{ title: null }, { type: 1 }, { userIds: 'invalid' }, { userIds: [1.5] }, { userIds: [String(users.owner.id)] }]) await create(body, { status: 400 });
          await create({ userIds: [users.owner.id, 2147483647] }, { status: 400 });
          await create({ userIds: [users.owner.id, users.owner.id] }, { status: 409 });
          assert.deepEqual([await prisma.notification.count(), await prisma.notificationRecipient.count()], before);
        });

        await t.test('pagination, unread count and query normalization stay scoped to the current user', async () => {
          const ids = [];
          for (let index = 0; index < 12; index++) {
            const result = await create(); ids.push(result.id);
            await prisma.notification.update({ where: { id: result.id }, data: { createdAt: new Date(Date.UTC(2026, 0, index + 1)) } });
          }
          await create({ userIds: [users.other.id] });
          await call('patch', read, { id: ids[0], body: { read: true } });
          const page = await call('get', inbox, { query: { page: '2.9', limit: '5.8', userId: users.other.id } });
          assert.deepEqual([page.page, page.pageSize, page.total, page.totalPages, page.unreadCount], [2, 5, 12, 3, 11]);
          assert.deepEqual(page.items.map(row => row.notificationId), ids.slice().reverse().slice(5, 10));
          assert.ok(page.items.every(row => row.userId === users.owner.id && !('recipients' in row.notification)));
          for (const query of [{ page: 'invalid', limit: 'invalid' }, { page: '-1', limit: '0' }, { page: 'Infinity', limit: 'Infinity' }]) {
            const result = await call('get', inbox, { query });
            assert.equal(result.page, 1); assert.equal(result.pageSize, query.limit === '0' ? 1 : query.limit === 'Infinity' ? 100 : 10);
          }
          const beyond = await call('get', inbox, { query: { page: 99, limit: 500 } });
          assert.equal(beyond.pageSize, 100); assert.equal(beyond.totalPages, 1); assert.deepEqual(beyond.items, []);
        });

        await t.test('read and delete mutate only own links, and deleting the last link retains the notification content', async () => {
          const shared = await create({ userIds: [users.owner.id, users.other.id] });
          const foreign = await create({ userIds: [users.other.id] });
          const marked = await call('patch', read, { id: shared.id, body: { read: true, userId: users.other.id } });
          assert.ok(marked.readAt); assert.equal(marked.userId, users.owner.id);
          assert.equal((await call('get', inbox, { role: 'other' })).unreadCount, 2);
          assert.equal((await call('patch', read, { id: shared.id, body: { read: false } })).readAt, null);
          for (const body of [{}, { read: null }, { read: 'true' }]) await call('patch', read, { id: shared.id, body, status: 400 });
          for (const id of [foreign.id, 2147483647, -1]) await call('patch', read, { id, body: { read: true }, status: 404 });
          for (const [method, route] of [['patch', read], ['delete', item]]) await call(method, route, { id: '1.5', body: { read: true }, status: 400 });
          assert.deepEqual(await call('patch', all), { count: 1 }); assert.deepEqual(await call('patch', all), { count: 0 });
          assert.deepEqual(await call('delete', item, { id: foreign.id }), { count: 0 });
          assert.deepEqual(await call('delete', item, { id: shared.id }), { count: 1 });
          assert.deepEqual(await call('delete', item, { id: shared.id }), { count: 0 });
          assert.equal(await prisma.notification.count({ where: { id: shared.id } }), 1);
          assert.deepEqual(await call('delete', item, { id: shared.id, role: 'other' }), { count: 1 });
          assert.equal(await prisma.notification.count({ where: { id: shared.id } }), 1);
        });

        await t.test('real SSE frames isolate users, carry mutations and do not replay previous events on reconnect', async () => {
          const owner = await notificationStream(origin, tokens.owner); channels.push(owner);
          const other = await notificationStream(origin, tokens.other, { query: true }); channels.push(other);
          const privateItem = await create();
          const shared = await create({ userIds: [users.owner.id, users.other.id] });
          await Promise.all([owner.waitFor('notification.created', data => data.notificationId === shared.id), other.waitFor('notification.created', data => data.notificationId === shared.id)]);
          assert.deepEqual(other.events.filter(event => event.type === 'notification.created').map(event => event.data.notificationId), [shared.id]);
          assert.deepEqual(owner.events.filter(event => event.type === 'notification.created').map(event => event.data.notificationId), [privateItem.id, shared.id]);
          await call('patch', read, { id: privateItem.id, body: { read: true } });
          await call('delete', item, { id: shared.id, role: 'other' });
          await call('patch', all); await call('patch', all, { role: 'other' });
          await Promise.all([owner.waitFor('notification.updated', data => data.readAll === true), other.waitFor('notification.updated', data => data.readAll === true)]);
          assert.ok(owner.events.some(event => event.type === 'notification.updated' && event.data.notificationId === privateItem.id && event.data.read === true));
          assert.equal(other.events.some(event => event.type === 'notification.updated' && event.data.notificationId === privateItem.id), false);
          assert.equal(owner.events.some(event => event.type === 'notification.deleted'), false);
          assert.ok(other.events.some(event => event.type === 'notification.deleted' && event.data.notificationId === shared.id));
          await owner.close(); await other.close();
          const reconnected = await notificationStream(origin, tokens.owner); channels.push(reconnected);
          await call('patch', all); await reconnected.waitFor('notification.updated', data => data.readAll === true);
          assert.equal(reconnected.events.some(event => event.type === 'notification.created'), false);
          await reconnected.close();
        });

        await t.test('an already-open SSE connection continues after deactivation while a new connection is refused', async () => {
          const connected = await notificationStream(origin, tokens.owner); channels.push(connected);
          await prisma.user.update({ where: { id: users.owner.id }, data: { activeStatus: false } });
          try {
            await call('get', stream, { status: 401 });
            const created = await create({ userIds: [users.owner.id] }, { role: 'other' });
            await connected.waitFor('notification.created', data => data.notificationId === created.id);
          } finally { await prisma.user.update({ where: { id: users.owner.id }, data: { activeStatus: true } }); await connected.close(); }
        });
      } finally { await Promise.all(channels.map(channel => channel.close())); await system.close(); }
    });
  } finally { await fixture.close(); }
});
