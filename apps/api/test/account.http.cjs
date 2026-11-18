const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const bcrypt = require('bcrypt');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, seedUsers, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { accountOpenApi } = require('../scripts/account-openapi.cjs');
const { AccountController } = require('../src/config/users/account.controller');

test('account preserves identity scope, serialization and password credential effects', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({ controllers: [AccountController], providers: [],
        seed: async prisma => {
          const result = await seedUsers(prisma, ['self', 'other', 'inactive']);
          await prisma.user.update({ where: { id: result.users.self.id }, data: { mobileEnabled: false, notifyCostCenterType: true, recebeNotificacaoAcoesAgendadas: true } });
          return result;
        },
      });
      try {
        const { prisma, users, password } = system;
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await accountOpenApi());
        const profile = '/api/account/me', passwordRoute = '/api/account/password';
        const login = (role, value = password) => http.post('/api/auth/login').send({ email: users[role].email, password: value });
        const tokens = {};
        for (const role of ['self', 'other']) tokens[role] = (await login(role).expect(201)).body.accessToken;
        const call = async (method, route, { body, role = 'self', query, status = 200 } = {}) => {
          const operation = http[method](route);
          if (role) operation.auth(tokens[role], { type: 'bearer' });
          if (body !== undefined) operation.send(body);
          if (query) operation.query(query);
          const response = await operation.expect(status); validate(method, route, response); return response.body;
        };
        const change = (body = {}, options = {}) => call('patch', passwordRoute, { body: {
          currentPassword: password, newPassword: 'synthetic-new-password', confirmNewPassword: 'synthetic-new-password', ...body,
        }, ...options });
        const state = () => prisma.user.findUniqueOrThrow({ where: { id: users.self.id } });
        t.beforeEach(async () => {
          await prisma.user.update({ where: { id: users.self.id }, data: {
            password: users.self.password, credentialVersion: 1, credentialUpdatedAt: new Date('2026-01-01T00:00:00Z'),
            activeStatus: true, codigoUsuarioVrMaster: users.self.codigoUsuarioVrMaster,
          } });
        });

        await t.test('identity checks precede profile access, DTO validation and password mutation', async () => {
          const before = await state();
          for (const [method, route] of [['get', profile], ['patch', passwordRoute]]) {
            await call(method, route, { role: null, body: method === 'patch' ? {} : undefined, status: 401 });
            const response = await http[method](route).auth('synthetic-invalid-token', { type: 'bearer' }).expect(401);
            validate(method, route, response);
          }
          for (const data of [{ activeStatus: false }, { codigoUsuarioVrMaster: null }]) {
            await prisma.user.update({ where: { id: users.self.id }, data });
            await call('get', profile, { status: 401 }); await change({}, { status: 401 });
            await prisma.user.update({ where: { id: users.self.id }, data: { activeStatus: true, codigoUsuarioVrMaster: before.codigoUsuarioVrMaster } });
          }
          assert.deepEqual(await state(), before);
        });

        await t.test('profile uses only the authenticated identity and excludes hashes despite query identifiers', async () => {
          const own = await call('get', profile, { query: { id: users.other.id, userId: users.other.id } });
          const persisted = await state();
          for (const field of ['id', 'identitySubject', 'name', 'email', 'codigoUsuarioVrMaster', 'credentialVersion']) assert.equal(own[field], persisted[field]);
          assert.equal(own.mobileEnabled, false); assert.equal(own.notifyCostCenterType, true); assert.equal(own.recebeNotificacaoAcoesAgendadas, true);
          assert.equal(own.password, undefined); assert.equal(own.UserPermission, undefined);
          assert.equal(JSON.stringify(own).includes(persisted.password), false);
          assert.equal(own.credentialUpdatedAt, persisted.credentialUpdatedAt.toISOString());
          assert.equal(own.createdAt, persisted.createdAt.toISOString());
          assert.equal((await call('get', profile, { role: 'other' })).id, users.other.id);
        });

        await t.test('invalid DTOs, mismatched confirmation and wrong current password preserve credentials', async () => {
          const before = await state();
          await call('patch', passwordRoute, { body: {}, status: 400 });
          for (const body of [{ currentPassword: null }, { currentPassword: '' }, { currentPassword: 1 }, { newPassword: null },
            { newPassword: 'short', confirmNewPassword: 'short' }, { confirmNewPassword: ['synthetic-new-password'] },
            { confirmNewPassword: 'different-confirmation' }]) await change(body, { status: 400 });
          await change({ currentPassword: 'wrong-synthetic' }, { status: 401 });
          await change({ currentPassword: 'wrong-synthetic', confirmNewPassword: 'different-confirmation' }, { status: 400 });
          assert.deepEqual(await state(), before);
        });

        await t.test('success changes only the own hash and credential metadata while the issued JWT remains valid', async () => {
          const before = await state();
          const other = await prisma.user.findUniqueOrThrow({ where: { id: users.other.id } });
          const result = await change({ userId: users.other.id, id: users.other.id, password: 'ignored-extra', credentialVersion: 999 });
          assert.deepEqual(result, { message: 'Senha alterada com sucesso' });
          const after = await state();
          assert.equal(await bcrypt.compare('synthetic-new-password', after.password), true);
          assert.equal(await bcrypt.compare(password, after.password), false); assert.equal(bcrypt.getRounds(after.password), 10);
          assert.equal(after.credentialVersion, before.credentialVersion + 1);
          assert.ok(after.credentialUpdatedAt > before.credentialUpdatedAt);
          for (const field of ['id', 'identitySubject', 'name', 'email', 'codigoUsuarioVrMaster', 'createdAt']) assert.deepEqual(after[field], before[field]);
          assert.deepEqual(await prisma.user.findUniqueOrThrow({ where: { id: users.other.id } }), other);
          assert.equal((await call('get', profile)).credentialVersion, after.credentialVersion);
          await login('self').expect(401); await login('self', 'synthetic-new-password').expect(201);
          await change({}, { status: 401 }); assert.equal((await state()).credentialVersion, after.credentialVersion);
        });

        await t.test('the current policy permits unchanged passwords, replay and whitespace without trimming', async () => {
          const body = { newPassword: password, confirmNewPassword: password };
          await change(body); await change(body); assert.equal((await state()).credentialVersion, 3);
          await change({ newPassword: '      ', confirmNewPassword: '      ' });
          assert.equal(await bcrypt.compare('      ', (await state()).password), true);
          assert.equal((await state()).credentialVersion, 4); await login('self', '      ').expect(201);
        });

        await t.test('a real SQL rejection leaves hash and version intact and allows explicit retry', async () => {
          const before = await state();
          await fixture.client.query('ALTER TABLE public."User" ADD CONSTRAINT account_fixture_write_failure CHECK ("id" <> 1001 OR "credentialVersion" <= 1)');
          try { await change({}, { status: 500 }); assert.deepEqual(await state(), before); }
          finally { await fixture.client.query('ALTER TABLE public."User" DROP CONSTRAINT account_fixture_write_failure'); }
          await change(); assert.equal((await state()).credentialVersion, 2);
          assert.equal(await bcrypt.compare('synthetic-new-password', (await state()).password), true);
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
