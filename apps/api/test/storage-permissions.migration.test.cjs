const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

test('storage permissions migration is repeatable and grants no access to existing users', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE "Permission" (id SERIAL PRIMARY KEY, code TEXT UNIQUE NOT NULL, label TEXT NOT NULL,
      "useStorePermission" BOOLEAN NOT NULL DEFAULT false, "groupPath" TEXT, active BOOLEAN NOT NULL DEFAULT true);
      CREATE TABLE "UserPermission" ("userId" INTEGER, "permissionId" INTEGER REFERENCES "Permission"(id));
      INSERT INTO "Permission" (code,label) VALUES ('existing:consultar','Existing');
      INSERT INTO "UserPermission" VALUES (7,1);`);
    const migration = readFileSync(join(__dirname, '../prisma/migrations/20261020180000_storage_file_management/migration.sql'), 'utf8');
    await db.exec(migration); await db.exec(migration);
    const permissions = (await db.query(`SELECT * FROM "Permission" WHERE code LIKE 'storage:%'`)).rows;
    assert.equal(permissions.length, 5);
    assert.ok(permissions.every((row) => row.active && !row.useStorePermission && row.groupPath === 'configuracoes/arquivos'));
    assert.deepEqual((await db.query('SELECT * FROM "UserPermission"')).rows, [{ userId: 7, permissionId: 1 }]);
  } finally { await db.close(); }
});
