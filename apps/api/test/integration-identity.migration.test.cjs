const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

test('migration preserva usuários existentes, gera subjects estáveis e isola sessões', async () => {
  const db = new PGlite();
  try {
    await db.exec('CREATE TABLE "User" (id INTEGER PRIMARY KEY, email TEXT); INSERT INTO "User" VALUES (0, \'admin@test\'), (7, \'person@test\');');
    await db.exec(readFileSync(join(__dirname, '../prisma/migrations/20261003090000_integration_identity/migration.sql'), 'utf8'));
    const initial = (await db.query('SELECT * FROM "User" ORDER BY id')).rows;
    assert.equal(initial.length, 2);
    assert.match(initial[0].identitySubject, /^[a-f0-9-]{36}$/);
    assert.notEqual(initial[0].identitySubject, initial[1].identitySubject);
    await db.query('UPDATE "User" SET email=$1 WHERE id=7', ['changed@test']);
    assert.equal((await db.query('SELECT "identitySubject" FROM "User" WHERE id=7')).rows[0].identitySubject, initial[1].identitySubject);
    await assert.rejects(db.query('UPDATE "User" SET "identitySubject"=$1 WHERE id=0', [initial[1].identitySubject]), /unique/);

    await db.query(`INSERT INTO "IntegrationSession" (id, "codeHash", "clientId", "redirectUri", "codeChallenge", "userId", "credentialVersion", "codeExpiresAt")
      VALUES (gen_random_uuid(), 'hash-only', 'ia-mns', 'https://ia.test/callback', 'challenge', 7, 1, CURRENT_TIMESTAMP + INTERVAL '1 minute')`);
    const consume = () => db.query(`UPDATE "IntegrationSession" SET "consumedAt"=CURRENT_TIMESTAMP, "accessTokenHash"='token-hash', "tokenExpiresAt"=CURRENT_TIMESTAMP+INTERVAL '5 minutes'
      WHERE "codeHash"='hash-only' AND "consumedAt" IS NULL AND "codeExpiresAt">CURRENT_TIMESTAMP RETURNING id`);
    const attempts = await Promise.all([consume(), consume()]);
    assert.deepEqual(attempts.map((result) => result.rows.length).sort(), [0, 1]);
    assert.equal((await consume()).rows.length, 0);

    await db.query('DELETE FROM "User" WHERE id=7');
    assert.equal((await db.query('SELECT * FROM "IntegrationSession"')).rows.length, 0);
    await db.query('INSERT INTO "User" (id,email) VALUES (7,\'new@test\')');
    assert.notEqual((await db.query('SELECT "identitySubject" FROM "User" WHERE id=7')).rows[0].identitySubject, initial[1].identitySubject);
  } finally { await db.close(); }
});
