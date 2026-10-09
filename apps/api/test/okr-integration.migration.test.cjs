const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const root = join(__dirname, '../prisma/migrations');
const okr = '20261001093000_okr_buyer_targets';
const run = (db, name) => db.exec(readFileSync(join(root, name, 'migration.sql'), 'utf8'));

for (const lateOkr of [false, true]) {
  test(`complete migration chain with OKR ${lateOkr ? 'after existing identity/IA-MNS' : 'in timestamp order'}`, async () => {
    const db = new PGlite();
    try {
      const migrations = readdirSync(root).filter(name => /^\d/.test(name)).sort();
      for (const name of migrations.filter(name => name < okr)) await run(db, name);
      await db.exec(`INSERT INTO "User" (id,name,email,password) VALUES
        (2,'Richard','richard@test','test'), (3,'Michael','michael@test','test'), (9,'Kaua','kaua@test','test');`);
      for (const name of migrations.filter(name => name >= okr && (!lateOkr || name !== okr) && name < '20261008230000')) await run(db, name);
      if (lateOkr) await run(db, okr);
      await run(db, '20261008230000_okr_permissions');
      const users = (await db.query('SELECT "identitySubject" FROM "User"')).rows;
      assert.equal(users.length, 3);
      assert.equal(new Set(users.map(row => row.identitySubject)).size, 3);
      assert.equal((await db.query('SELECT * FROM "OkrBuyerResponsibility" WHERE "userId"=9')).rows.length, 10);
      assert.equal((await db.query('SELECT * FROM "UserPermission"')).rows.length, 5);
      assert.equal((await db.query(`SELECT * FROM "Permission" WHERE code='ia-mns:acessar'`)).rows.length, 1);
      await run(db, '20261008230000_okr_permissions');
      assert.equal((await db.query('SELECT * FROM "UserPermission"')).rows.length, 5);
      await db.exec(`INSERT INTO "OkrBuyerTarget" (id,"mercadologico1","periodType","referenceDate","marginOnSale","createdByUserId","updatedAt")
        VALUES ('weekly',10,'WEEKLY','2026-09-28',25,2,CURRENT_TIMESTAMP), ('monthly',10,'MONTHLY','2026-10-01',28,3,CURRENT_TIMESTAMP);`);
      await assert.rejects(db.exec(`INSERT INTO "OkrBuyerTarget" SELECT 'duplicate',"mercadologico1","periodType","referenceDate","marginOnSale","createdByUserId","createdAt","updatedAt" FROM "OkrBuyerTarget" WHERE id='weekly'`), /unique/);
      await assert.rejects(db.exec('DELETE FROM "User" WHERE id=2'), /foreign key/);
      await db.exec(`INSERT INTO "IntegrationSession" (id,"codeHash","clientId","redirectUri","codeChallenge","userId","credentialVersion","codeExpiresAt")
        VALUES (gen_random_uuid(),'hash','ia-mns','https://ia.test/callback','challenge',9,1,CURRENT_TIMESTAMP);`);
      await db.exec('DELETE FROM "UserPermission" WHERE "userId"=9; DELETE FROM "User" WHERE id=9');
      assert.equal((await db.query('SELECT * FROM "IntegrationSession"')).rows.length, 0);
      assert.equal((await db.query('SELECT * FROM "OkrBuyerResponsibility"')).rows.length, 0);
    } finally { await db.close(); }
  });
}
