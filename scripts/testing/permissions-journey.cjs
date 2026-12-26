const assert = require('node:assert/strict');
const { createPostgresFixture, withEnvironment } = require('./postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('../../apps/api/test/support/authenticated-application.cjs');
const { AccountController } = require('../../apps/api/src/config/users/account.controller');
const { UsersController } = require('../../apps/api/src/config/users/users.controller');
const { UsersService } = require('../../apps/api/src/config/users/users.service');
const { PermissionsController } = require('../../apps/api/src/config/permissions/permissions.controller');
const { PermissionsService } = require('../../apps/api/src/config/permissions/permissions.service');
const { StoresController } = require('../../apps/api/src/config/stores/stores.controller');
const { StoresService } = require('../../apps/api/src/config/stores/stores.service');
const { runPermissionsJourney } = require('../../apps/web/test/permissions-journey.cjs');

async function seed(prisma) {
  const { users, password } = await seedUsers(prisma, [
    'editor', 'target', 'other', 'partner', 'source', 'removed', 'missing', 'leaving',
  ]);
  for (const [id, name] of [[9101, 'Loja A'], [9102, 'Loja B']]) {
    await prisma.store.create({ data: { id, description: name, storeName: name, activeStatus: true, cnpj: 'fixture-' + id } });
  }
  const createPermission = (code, label, useStorePermission = false) => prisma.permission.create({
    data: { code, label, useStorePermission, groupPath: 'synthetic' },
  });
  const edit = await createPermission('permissions:editar', 'Administrar acessos');
  const general = await createPermission('synthetic:global', 'Acesso geral');
  const scoped = await createPermission('synthetic:store', 'Acesso por loja', true);
  const editorGrant = await prisma.userPermission.create({
    data: { userId: users.editor.id, permissionId: edit.id },
  });
  await prisma.userPermission.create({ data: { userId: users.removed.id, permissionId: general.id } });
  return { users, password, general, scoped, editorGrant };
}

async function exerciseRecovery({ app, prisma, users, password, general, scoped, editorGrant }, client) {
  const grants = userId => prisma.userPermission.findMany({ where: { userId }, orderBy: { id: 'asc' } });
  const targets = [users.target.id, users.other.id];
  // Legacy store grants can coexist with a global grant even for a global-only control.
  const legacy = new Map();
  for (const userId of targets) {
    legacy.set(userId, await prisma.userPermission.create({
      data: { userId, permissionId: general.id, storeId: 9102 },
    }));
  }
  const removable = new Set(['source', 'removed', 'missing', 'leaving']);
  const partial = new Map();
  const retained = new Map();
  let partnerGrant;

  await runPermissionsJourney({
    app, password,
    users: Object.fromEntries(Object.entries(users).map(([role, { id, name, email }]) => [role, { id, name, email }])),
    async removeUser(role) {
      assert.ok(removable.delete(role));
      const userId = users[role].id;
      if (role === 'removed' || role === 'leaving') {
        assert.deepEqual((await grants(userId)).map(row => [row.permissionId, row.storeId]), [[general.id, null]]);
      }
      await app.get(UsersService).remove(userId);
      assert.equal(await prisma.user.count({ where: { id: userId } }), 0);
      assert.deepEqual(await grants(userId), []);
    },
    async revokeConcurrentGrant() {
      const userId = users.other.id;
      await app.get(PermissionsService).updateUserPermission(userId, { permissionsCode: [general.code], enable: false });
      assert.deepEqual(await grants(userId), [legacy.get(userId), retained.get(userId)]);
    },
    async failStore(userId) {
      assert.ok(targets.includes(userId));
      assert.deepEqual(await grants(userId), [legacy.get(userId)]);
      // Reject only this user's store PATCH. The global PATCH can still commit.
      await client.query(`
        ALTER TABLE "UserPermission" ADD CONSTRAINT fixture_store_unavailable
        CHECK ("userId" <> ${userId} OR "storeId" IS DISTINCT FROM 9101)
      `);
    },
    async afterPartial(userId) {
      const rows = await grants(userId);
      assert.equal(rows.length, 2);
      assert.deepEqual(rows[0], legacy.get(userId));
      assert.equal(rows[1].permissionId, general.id);
      assert.equal(rows[1].storeId, null);
      partial.set(userId, rows[1]);
      if (userId === users.other.id) {
        const partner = await grants(users.partner.id);
        assert.equal(partner.length, 1);
        [partnerGrant] = partner;
        assert.equal(partnerGrant.permissionId, general.id);
        assert.equal(partnerGrant.storeId, null);
      }
      await client.query('ALTER TABLE "UserPermission" DROP CONSTRAINT fixture_store_unavailable');
    },
    async afterRetry(userId) {
      const rows = await grants(userId);
      assert.equal(rows.length, 3);
      assert.deepEqual(rows.slice(0, 2), [legacy.get(userId), partial.get(userId)]);
      assert.equal(rows[2].permissionId, scoped.id);
      assert.equal(rows[2].storeId, 9101);
      retained.set(userId, rows[2]);
    },
    async failRead(userId) {
      const original = partial.get(userId);
      assert.deepEqual(await grants(userId), [legacy.get(userId), original, retained.get(userId)]);
      // The revocation commits, then the editor no longer has access to GET another user's grants.
      await client.query(`
        CREATE FUNCTION fixture_revoke_editor() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          DELETE FROM "UserPermission" WHERE id = ${editorGrant.id};
          RETURN NULL;
        END; $$;
        CREATE TRIGGER fixture_revoke_editor AFTER DELETE ON "UserPermission"
        FOR EACH ROW WHEN (OLD.id = ${original.id}) EXECUTE FUNCTION fixture_revoke_editor();
      `);
    },
    async restoreRead(userId) {
      assert.deepEqual(await grants(users.editor.id), []);
      assert.deepEqual(await grants(userId), [legacy.get(userId), retained.get(userId)]);
      await client.query('DROP TRIGGER fixture_revoke_editor ON "UserPermission"; DROP FUNCTION fixture_revoke_editor()');
      await prisma.userPermission.create({ data: editorGrant });
    },
  });
  assert.equal(removable.size, 0);
  for (const userId of targets) {
    const rows = await grants(userId);
    assert.deepEqual(rows.slice(0, 2), [legacy.get(userId), retained.get(userId)]);
    assert.deepEqual(rows.slice(2).map(row => [row.permissionId, row.storeId]),
      userId === users.other.id ? [[general.id, null]] : []);
  }
  assert.deepEqual(await grants(users.partner.id), [partnerGrant]);
  assert.deepEqual(await grants(users.editor.id), [editorGrant]);
}

async function main() {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [AccountController, UsersController, PermissionsController, StoresController],
        providers: [PermissionsService, StoresService],
        seed,
      });
      try { await exerciseRecovery(system, fixture.client); }
      finally { await system.close(); }
    });
  } finally { await fixture.close(); }
}

main().then(() => {
  console.log('Permissões confirmadas na página e na modal com recuperação de falhas e reenvio seletivo.');
}).catch(error => { console.error(error.stack); process.exitCode = 1; });
