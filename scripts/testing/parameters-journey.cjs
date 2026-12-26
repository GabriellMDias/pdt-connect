const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { createPostgresFixture, withEnvironment } = require('./postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('../../apps/api/test/support/authenticated-application.cjs');
const { AccountController } = require('../../apps/api/src/config/users/account.controller');
const { PermissionsController } = require('../../apps/api/src/config/permissions/permissions.controller');
const { PermissionsService } = require('../../apps/api/src/config/permissions/permissions.service');
const { StoresController } = require('../../apps/api/src/config/stores/stores.controller');
const { StoresService } = require('../../apps/api/src/config/stores/stores.service');
const { ParametersController } = require('../../apps/api/src/config/parameters/parameters.controller');
const { ParametersService } = require('../../apps/api/src/config/parameters/parameters.service');
const { runParametersJourney } = require('../../apps/web/test/parameters-journey.cjs');

const marker = 'synthetic-' + randomUUID();
const replacement = marker + '-replacement';

async function seed(prisma) {
  const { users, password } = await seedUsers(prisma, ['editor']);
  for (const code of ['parameters:consultar', 'parameters:editar']) {
    const permission = await prisma.permission.upsert({
      where: { code }, update: { active: true }, create: { code, label: code },
    });
    await prisma.userPermission.create({ data: { userId: users.editor.id, permissionId: permission.id } });
  }
  for (const [id, name] of [[9101, 'Loja A'], [9102, 'Loja B'], [9103, 'Loja C']]) {
    await prisma.store.create({ data: { id, description: name, storeName: name, activeStatus: true, cnpj: 'fixture-' + id } });
  }
  const define = (code, type, scope) => prisma.parameterDefinition.create({
    data: { code, description: 'Parâmetro sintético', type, scope },
  });
  const both = await define('SYN_BOTH', 'STRING', 'BOTH');
  const store = await define('SYN_STORE', 'STRING', 'STORE');
  const flag = await define('SYN_FLAG', 'BOOL', 'STORE');
  const json = await define('SYN_JSON', 'JSON', 'BOTH');
  const integer = await define('SYN_INT', 'INT', 'BOTH');
  const decimal = await define('SYN_DECIMAL', 'DECIMAL', 'GLOBAL');
  const secret = await define('sankhya.password', 'STRING', 'BOTH');
  const global = await prisma.parameterValue.create({
    data: { definitionId: both.id, tenantKey: 'GLOBAL', value: 'global 0' },
  });
  const override = await prisma.parameterValue.create({
    data: { definitionId: both.id, tenantKey: 'STORE:9101', storeId: 9101, value: 'local A' },
  });
  const legacy = [];
  for (const [storeId, value] of [
    [null, '{BROKEN_FIXTURE_GLOBAL'], [9101, '{"from":"A"}'], [9102, '{BROKEN_FIXTURE_STORE'],
  ]) {
    const tenantKey = storeId == null ? 'GLOBAL' : 'STORE:' + storeId;
    legacy.push(await prisma.parameterValue.create({ data: { definitionId: json.id, tenantKey, storeId, value } }));
  }
  const integerGlobal = await prisma.parameterValue.create({
    data: { definitionId: integer.id, tenantKey: 'GLOBAL', value: '7' },
  });
  const integerStore = await prisma.parameterValue.create({
    data: { definitionId: integer.id, tenantKey: 'STORE:9102', storeId: 9102, value: '9007199254740993' },
  });
  const decimalGlobal = await prisma.parameterValue.create({
    data: { definitionId: decimal.id, tenantKey: 'GLOBAL', value: '12345678901234567890.1234567890123456789000' },
  });
  const secretGlobal = await prisma.parameterValue.create({
    data: { definitionId: secret.id, tenantKey: 'GLOBAL', value: marker + '-global' },
  });
  const secretStore = await prisma.parameterValue.create({
    data: { definitionId: secret.id, tenantKey: 'STORE:9102', storeId: 9102, value: marker + '-store' },
  });
  return {
    login: { email: users.editor.email, password }, both, store, flag, global, override, legacy,
    integerGlobal, integerStore, decimalGlobal, secretGlobal, secretStore,
  };
}

async function exercise({
  app, prisma, login, both, store, flag, global, override, legacy, integerGlobal, integerStore, decimalGlobal,
  secretGlobal, secretStore,
}, client) {
  const [invalidGlobal, , invalidStore] = legacy;
  const definitions = [both.id, store.id, flag.id, invalidGlobal.definitionId, integerGlobal.definitionId, decimalGlobal.definitionId];
  const rows = () => prisma.parameterValue.findMany({
    where: { definitionId: { in: definitions } }, orderBy: { id: 'asc' },
  });
  const existing = value => [{ ...global, value }, override, ...legacy, integerGlobal, integerStore, decimalGlobal];
  async function verifyInsert(before, definitionId, storeId, value) {
    const saved = await rows();
    assert.equal(saved.length, before.length + 1);
    assert.deepEqual(saved.slice(0, -1), before);
    const { id, ...added } = saved.at(-1);
    assert.ok(id > 0);
    assert.deepEqual(added, { definitionId, tenantKey: 'STORE:' + storeId, storeId, value });
    return saved;
  }
  let recovered;
  async function verifyUpdate(target, value) {
    recovered = recovered.map(row => row.id === target.id ? { ...row, value } : row);
    assert.deepEqual(await rows(), recovered);
  }
  async function verifySecrets(store) {
    const values = await prisma.parameterValue.findMany({
      where: { definitionId: secretGlobal.definitionId }, orderBy: { id: 'asc' },
    });
    // Avoid printing either value in an assertion diff.
    assert.ok(isDeepStrictEqual(values, [secretGlobal, store]), 'Unexpected change to protected parameters.');
  }
  await runParametersJourney({
    app, login, marker, replacement,
    async failStore() {
      assert.deepEqual(await rows(), existing('global 1'));
      await client.query(`
        CREATE FUNCTION fixture_reject_override() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Fixture rejected store override'; END; $$;
        CREATE TRIGGER fixture_reject_override BEFORE INSERT ON "ParameterValue"
        FOR EACH ROW WHEN (NEW."definitionId" = ${both.id} AND NEW."storeId" = 9102)
        EXECUTE FUNCTION fixture_reject_override();
      `);
    },
    async afterPartial() {
      assert.deepEqual(await rows(), existing('global 2'));
      await client.query('DROP TRIGGER fixture_reject_override ON "ParameterValue"; DROP FUNCTION fixture_reject_override()');
    },
    async removeDefinition() {
      recovered = await verifyInsert(existing('global 2'), both.id, 9102, 'local B');
      await prisma.parameterDefinition.delete({ where: { id: store.id } });
    },
    async restoreDefinition() {
      await prisma.parameterDefinition.create({ data: store });
    },
    async afterString() {
      recovered = await verifyInsert(recovered, store.id, 9101, 'primeiro valor');
    },
    async beforeRepair() {
      recovered = await verifyInsert(recovered, flag.id, 9103, 'false');
    },
    afterGlobalRepair: () => verifyUpdate(invalidGlobal, '{"fixed":true}'),
    afterStoreRepair: () => verifyUpdate(invalidStore, 'null'),
    afterDecimal: () => verifyUpdate(decimalGlobal, '98765432109876543210.00000000000000000100'),
    async beforeRotation() {
      await verifyUpdate(integerStore, '9007199254740991');
      await verifySecrets(secretStore);
    },
  });
  await verifySecrets({ ...secretStore, value: replacement });
  assert.deepEqual(await rows(), recovered);
}

async function main() {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [AccountController, PermissionsController, StoresController, ParametersController],
        providers: [PermissionsService, StoresService, ParametersService],
        seed,
      });
      try { await exercise(system, fixture.client); }
      finally { await system.close(); }
    });
  } finally { await fixture.close(); }
}

main().then(() => {
  console.log('Parâmetros confirmados por loja com reenvio seletivo, reparo de JSON, precisão numérica e rotação de segredo.');
}).catch(error => {
  console.error(error.stack?.includes(marker) ? 'Falha na verificação do parâmetro protegido.' : error.stack);
  process.exitCode = 1;
});
