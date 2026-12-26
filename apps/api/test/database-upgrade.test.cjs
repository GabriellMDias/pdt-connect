const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { dirname, join, posix } = require('node:path');
const test = require('node:test');
const { createPostgresFixture, root } = require('../../../scripts/testing/postgres.cjs');

const release = 'f6951f2338c296040a3b52e950fe0dcc329fd88f'; // GitHub Release v1.1.2
const migrationsPath = 'apps/api/prisma/migrations';
const normalize = (source) => source.replaceAll('\r\n', '\n');

async function materializeReleasedMigrations(destination) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 10000 });
  let paths;
  try {
    paths = git('ls-tree', '-r', '--name-only', release, '--', migrationsPath).trim().split('\n');
  } catch {
    throw new Error(`Migration baseline ${release} is unavailable. Fetch the history for tag v1.1.2.`);
  }
  assert.ok(paths.includes(`${migrationsPath}/migration_lock.toml`));
  const names = [];
  for (const path of paths) {
    const name = path.slice(migrationsPath.length + 1);
    assert.match(name, /^(migration_lock\.toml|\d{14}_[a-z0-9_]+\/migration\.sql)$/i);
    const released = git('show', `${release}:${path}`);
    const current = await readFile(join(root, path), 'utf8');
    assert.equal(normalize(current), normalize(released), `Released migration changed: ${name}`);
    await mkdir(join(destination, posix.dirname(name)), { recursive: true });
    await writeFile(join(destination, name), released);
    if (name.endsWith('/migration.sql')) names.push(posix.dirname(name));
  }
  assert.equal(names.length, 33, 'expected the complete v1.1.2 migration history');
  return names;
}

async function migrationHistory(client) {
  const { rows } = await client.query(`
    SELECT migration_name, checksum, finished_at IS NOT NULL AS finished,
      rolled_back_at IS NOT NULL AS rolled_back
    FROM "_prisma_migrations" ORDER BY migration_name
  `);
  for (const row of rows) {
    assert.ok(row.finished && !row.rolled_back, `Unsuccessful migration: ${row.migration_name}`);
  }
  return rows;
}

async function seedReleasedSchema(client) {
  await client.query(`
    INSERT INTO "Store" (id, "storeName", cnpj, "activeStatus") VALUES
      (1, 'Fixture store 1', 'fixture-store-1', true), (2, 'Fixture store 2', 'fixture-store-2', true),
      (3, 'Grant only', 'fixture-store-3', true),
      (4, 'Parameter only', 'fixture-store-4', true),
      (5, 'Legacy deletion', 'fixture-store-5', true);
    WITH definition AS (
      INSERT INTO "ParameterDefinition" (code, description, "updatedAt")
      VALUES ('FIXTURE_UPGRADE', 'Fixture store overrides', CURRENT_TIMESTAMP) RETURNING id
    )
    INSERT INTO "ParameterValue" ("definitionId", "storeId", "tenantKey", value)
    SELECT definition.id, v.store_id, v.tenant, v.content FROM definition CROSS JOIN (VALUES
      (NULL, 'GLOBAL', 'fixture global'), (4, 'STORE:4', 'fixture override'), (5, 'STORE:5', 'fixture legacy')
    ) AS v(store_id, tenant, content);
    -- Reproduce an orphan through the released ON DELETE SET NULL constraint.
    DELETE FROM "Store" WHERE id = 5;
    INSERT INTO "CostCenter" (id, description) VALUES (10, 'Fixture cost center');
    INSERT INTO "CostCenterType" (description, id_costcentertype_vr, "useParticipationStore", "useParticipationCostCenter")
    VALUES ('Existing allocation', 51, false, true);
    INSERT INTO "User" (name, email, password, "codigoUsuarioVrMaster", "activeStatus") VALUES
      ('Active fixture', 'active@example.invalid', 'unused-synthetic', 101, true),
      ('Inactive fixture', 'inactive@example.invalid', 'unused-synthetic', NULL, false);
    WITH permission AS (
      INSERT INTO "Permission" (code, label, "useStorePermission")
      VALUES ('fixture:consultar', 'Fixture store permission', true),
             ('fixture:global', 'Fixture global grant', true)
      RETURNING id, code
    )
    INSERT INTO "UserPermission" ("userId", "permissionId", "storeId")
    SELECT u.id, permission.id, scope.store_id FROM "User" u CROSS JOIN permission
    JOIN (VALUES ('fixture:consultar', 1), ('fixture:consultar', 3), ('fixture:global', NULL))
      AS scope(code, store_id) ON scope.code = permission.code
    WHERE u.email = 'active@example.invalid';
    INSERT INTO "MonthlyResult" (
      "storeId", "costCenterId", date, "recBruta", devolucao, imposto, custo, embalagem,
      quebra, "recCom", "despesaPessoal", "despesaPessoalRat", "despesaOperacional"
    ) VALUES
      (1, 10, '2026-01-01', 125.5, 3, 4, 20, 1, 2, 8, 11, 5, 9),
      (1, 10, '2026-01-15', 250, 0, 1, 31, 1, 4, 5, 12, 7, 9),
      (1, 10, '2026-02-01', 30, 0, 1, 12, 0, 0, 0, 1, 2, 3),
      (2, 10, '2026-01-01', 90, 3, 2, 18, 1, 1, 1, 9, 4, 5);
  `);
}

async function readFixtureParameters(client) {
  return (await client.query(`
    SELECT v.id, v."definitionId", v."storeId", v."tenantKey", v.value
    FROM "ParameterValue" v JOIN "ParameterDefinition" d ON d.id = v."definitionId"
    WHERE d.code = 'FIXTURE_UPGRADE' ORDER BY v.id
  `)).rows;
}

async function readReleasedData(client) {
  return {
    users: (await client.query(`
      SELECT id, name, email, "codigoUsuarioVrMaster", "activeStatus" FROM "User" ORDER BY id
    `)).rows,
    grants: (await client.query(`
      SELECT g.id, g."userId", g."permissionId", p.code, p."useStorePermission", g."storeId", s."storeName"
      FROM "UserPermission" g JOIN "Permission" p ON p.id = g."permissionId"
      LEFT JOIN "Store" s ON s.id = g."storeId"
      WHERE p.code IN ('fixture:consultar', 'fixture:global') ORDER BY p.code, g."storeId"
    `)).rows,
    results: (await client.query('SELECT * FROM "MonthlyResult" ORDER BY id')).rows,
    allocationTypes: (await client.query('SELECT * FROM "CostCenterType" ORDER BY id')).rows,
    parameters: await readFixtureParameters(client),
  };
}

async function readUpgradedData(client) {
  return {
    identities: (await client.query(`
      SELECT id, "identitySubject", "mobileEnabled", "credentialVersion" FROM "User" ORDER BY id
    `)).rows,
    consolidations: (await client.query(`
      SELECT "storeId", to_char(month, 'YYYY-MM-DD') AS month, status,
        "consolidatedAt" IS NOT NULL AS dated, "consolidatedByUserId" AS actor
      FROM "MonthlyResultConsolidation" ORDER BY "storeId", month
    `)).rows,
  };
}

test('published v1.1.2 PostgreSQL data survives the current Prisma migration chain', { timeout: 300_000 }, async () => {
  const temporaryParent = await realpath(tmpdir());
  const historical = await mkdtemp(join(temporaryParent, 'pdt-released-migrations-'));
  try {
    const releasedNames = await materializeReleasedMigrations(historical);
    const currentNames = (await readdir(join(root, migrationsPath), { withFileTypes: true }))
      .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
    assert.ok(currentNames.length > releasedNames.length);
    assert.deepEqual(currentNames.slice(0, releasedNames.length), releasedNames, 'append migrations after the published history');

    const fixture = await createPostgresFixture();
    const { client } = fixture;
    try {
      await fixture.deployMigrations(historical);
      const releasedHistory = await migrationHistory(client);
      assert.deepEqual(releasedHistory.map((row) => row.migration_name), releasedNames);
      await seedReleasedSchema(client);
      const releasedData = await readReleasedData(client);
      assert.equal(releasedData.users.length, 2);
      assert.deepEqual(releasedData.grants.map(g => [g.code, g.storeId]), [
        ['fixture:consultar', 1], ['fixture:consultar', 3], ['fixture:global', null],
      ]);
      assert.equal(releasedData.results.length, 4);
      assert.equal(releasedData.allocationTypes.length, 1);
      assert.deepEqual(releasedData.parameters.map(p => [p.tenantKey, p.storeId]).sort(), [
        ['GLOBAL', null], ['STORE:4', 4], ['STORE:5', null],
      ]);

      await fixture.deployMigrations();
      const upgradedHistory = await migrationHistory(client);
      assert.deepEqual(upgradedHistory.map((row) => row.migration_name), currentNames);
      assert.deepEqual(upgradedHistory.slice(0, releasedHistory.length), releasedHistory);
      // Store 3 has no financial rows or other dependencies that could mask a missing grant restriction.
      await assert.rejects(client.query('DELETE FROM "Store" WHERE id = 3'), {
        code: '23503', constraint: 'UserPermission_storeId_fkey',
      });
      await assert.rejects(client.query('DELETE FROM "Store" WHERE id = 4'), {
        code: '23503', constraint: 'ParameterValue_storeId_fkey',
      });
      assert.deepEqual(await readFixtureParameters(client), releasedData.parameters);
      await client.query('BEGIN');
      try {
        assert.equal((await client.query('UPDATE "Store" SET id = 6 WHERE id = 4')).rowCount, 1);
        assert.deepEqual(await readFixtureParameters(client), releasedData.parameters.map(p =>
          p.storeId === 4 ? { ...p, storeId: 6, tenantKey: 'STORE:6' } : p
        ));
      } finally {
        await client.query('ROLLBACK');
      }
      assert.deepEqual(await readReleasedData(client), releasedData);
      assert.equal((await client.query('SELECT 1 FROM "PendingCostCenterTypeNotification"')).rowCount, 0);

      const upgraded = await readUpgradedData(client);
      assert.deepEqual(upgraded.consolidations, [
        { storeId: 1, month: '2026-01-01', status: 'CONSOLIDATED', dated: true, actor: null },
        { storeId: 1, month: '2026-02-01', status: 'CONSOLIDATED', dated: true, actor: null },
        { storeId: 2, month: '2026-01-01', status: 'CONSOLIDATED', dated: true, actor: null },
      ]);
      for (const identity of upgraded.identities) {
        assert.match(identity.identitySubject, /^[a-f0-9-]{36}$/);
        assert.equal(identity.mobileEnabled, true);
        assert.equal(identity.credentialVersion, 1);
      }
      assert.equal(new Set(upgraded.identities.map((row) => row.identitySubject)).size, 2);
      await assert.rejects(client.query(`
        INSERT INTO "User" (name, email, password, "identitySubject")
        VALUES ('Duplicate subject', 'duplicate@example.invalid', 'unused-synthetic', $1)
      `, [upgraded.identities[0].identitySubject]), { code: '23505', constraint: 'User_identitySubject_key' });
      await assert.rejects(client.query(`
        INSERT INTO "MonthlyResultConsolidation" ("storeId", month, "updatedAt")
        VALUES (1, '2026-01-01', CURRENT_TIMESTAMP)
      `), { code: '23505', constraint: 'MonthlyResultConsolidation_storeId_month_key' });

      await fixture.deployMigrations();
      assert.deepEqual(await migrationHistory(client), upgradedHistory);
      assert.deepEqual(await readUpgradedData(client), upgraded);
      console.info(`Verified v1.1.2 upgrade: ${releasedNames.length} historical and ${currentNames.length - releasedNames.length} new migrations.`);
    } finally {
      await fixture.close();
    }
  } finally {
    assert.equal(dirname(await realpath(historical)), temporaryParent);
    await rm(historical, { recursive: true, force: true });
  }
});
