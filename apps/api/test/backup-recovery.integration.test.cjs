const test = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { promisify } = require('node:util');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');

require('ts-node').register({ project: resolve(__dirname, '../tsconfig.json'), transpileOnly: true });
const { BackupCoordinationService } = require('../src/backup/backup-coordination.service.ts');
const { writeEncryptedArchive, hashFile } = require('../src/backup/backup-archive.ts');
const { StorageUsageService } = require('../src/storage/storage-usage.service.ts');
const { ConfigService } = require('@nestjs/config');

const restoreProgram = 'pdt-test-pg-restore';

function loadRecoveryCli(restore) {
  // The CLI captures promisify(execFile) at load time. Route only this test's
  // restore executable into the container and immediately restore the export.
  const original = childProcess.execFile;
  const execFile = (...args) => original(...args);
  execFile[promisify.custom] = async (command, args, options) => {
    assert.equal(command, restoreProgram);
    return restore(args, options.env);
  };
  try {
    childProcess.execFile = execFile;
    return require('../src/backup/backup-cli.ts');
  } finally {
    childProcess.execFile = original;
  }
}

async function checkMaintenance(source) {
  const first = new BackupCoordinationService();
  const second = new BackupCoordinationService();
  const writerEntered = Promise.withResolvers();
  const finishWriter = Promise.withResolvers();
  const backupEntered = Promise.withResolvers();
  const finishBackup = Promise.withResolvers();
  let writer;
  let backup;
  try {
    writer = first.withShared(async () => {
      writerEntered.resolve();
      await finishWriter.promise;
    });
    await Promise.race([writerEntered.promise, writer]);
    backup = second.withExclusive(async () => {
      backupEntered.resolve();
      await finishBackup.promise;
    });
    // Observe a rejection even if it arrives while the lock query is running.
    backup.catch(() => {});
    const enteredEarly = backupEntered.promise.then(() => true);
    let waiting = false;
    for (let attempt = 0; attempt < 100 && !waiting; attempt++) {
      const { rows: [row] } = await source.query(`
        SELECT EXISTS (
          SELECT 1 FROM pg_locks WHERE locktype = 'advisory'
            AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
            AND classid = 764903 AND objid = 2 AND mode = 'ExclusiveLock' AND NOT granted
        ) AS waiting
      `);
      waiting = row.waiting;
      if (!waiting) {
        const entered = await Promise.race([delay(50, false), backup, enteredEarly]);
        assert.equal(entered, false, 'backup entered while a writer still held the lock');
      }
    }
    assert.ok(waiting, 'PostgreSQL shows backup waiting on the in-flight writer');
    await assert.rejects(first.withShared(async () => assert.fail('new writer entered')), /Backup em preparação/);
    finishWriter.resolve();
    await writer;
    await Promise.race([backupEntered.promise, backup]);
    await assert.rejects(first.withShared(async () => assert.fail('writer entered during backup')), /Backup em preparação/);
    finishBackup.resolve();
    await backup;
    await first.withShared(async () => {});
    await first.withShared(() => first.withExclusive(async () => {}));
    await assert.rejects(first.withExclusive(async () => { throw new Error('synthetic failure'); }), /synthetic failure/);
    await second.withShared(async () => {});
  } finally {
    finishWriter.resolve();
    finishBackup.resolve();
    await Promise.allSettled([writer, backup]);
    await Promise.all([first.onModuleDestroy(), second.onModuleDestroy()]);
  }
}

const migrationHistory = (client) => client.query(`
  SELECT migration_name, checksum FROM "_prisma_migrations"
  WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name
`).then(({ rows }) => rows);

const storedFiles = [
  ['sped/input.txt', 'storage/sped/input.txt'],
  ['display-media/media.bin', 'storage/display-media/media.bin'],
  ['product-images/image.bin', 'storage/product-images/image.bin'],
  ['mobile-releases/mobile.apk', 'storage/uploads/mobile-updates/android/mobile.apk'],
  ['display-releases/display.apk', 'storage/uploads/display-updates/android/display.apk'],
  ['extra-uploads/attachment.bin', 'storage/uploads/attachment.bin'],
  ['server-config/example.conf', 'files/server-config/example.conf'],
];

async function checkRecovery(fixture, root) {
  const { client: source } = fixture;
  const { rows: [user] } = await source.query(`
    INSERT INTO "User" (name, email, password) VALUES ('Recovery fixture', 'restore@example.invalid', 'unused-fixture')
    RETURNING id, email, "identitySubject"
  `);
  const { rows: [notification] } = await source.query(`
    INSERT INTO "Notification" (type, title, message) VALUES ('test', 'Recovery fixture', 'synthetic notice')
    RETURNING id, message
  `);
  await source.query(
    'INSERT INTO "NotificationRecipient" ("notificationId", "userId") VALUES ($1, $2)',
    [notification.id, user.id],
  );
  const { rows: [pending] } = await source.query(`
    WITH allocation AS (
      INSERT INTO "CostCenterType" (description, id_costcentertype_vr, "useParticipationStore", "useParticipationCostCenter")
      VALUES ('Pending allocation', 51, false, true) RETURNING id
    )
    INSERT INTO "PendingCostCenterTypeNotification" ("costCenterTypeId", "requestId")
    SELECT id, $1 FROM allocation RETURNING *
  `, [randomUUID()]);
  const { rows: [override] } = await source.query(`
    WITH store AS (
      INSERT INTO "Store" (id, "storeName", cnpj, "activeStatus")
      VALUES (71, 'Recovery store', 'fixture-recovery', true) RETURNING id
    ), definition AS (
      INSERT INTO "ParameterDefinition" (code, description, "updatedAt")
      VALUES ('FIXTURE_RECOVERY', 'Restored store override', CURRENT_TIMESTAMP) RETURNING id
    )
    INSERT INTO "ParameterValue" ("definitionId", "storeId", "tenantKey", value)
    SELECT definition.id, store.id, 'STORE:71', 'synthetic' FROM definition CROSS JOIN store RETURNING *
  `);

  const history = await migrationHistory(source);
  assert.ok(history.length > 0);
  const stage = join(root, 'stage');
  const dump = fixture.runPostgresTool('pg_dump', source.database, ['--format=custom', '--blobs']);
  const recoveryEnvironment = Buffer.from('{"NODE_ENV":"test"}');
  const contents = [
    ['database/main.dump', dump],
    ['runtime/environment.json', recoveryEnvironment],
    ...storedFiles.map(([file], index) => [`files/${file}`, Buffer.from([0, index, 255])]),
  ];
  const files = [];
  for (const [path, bytes] of contents) {
    const filename = join(stage, path);
    await mkdir(dirname(filename), { recursive: true });
    await writeFile(filename, bytes);
    files.push({ path, size: bytes.length, sha256: await hashFile(filename) });
  }
  const { rows: [version] } = await source.query('SHOW server_version');
  const manifest = {
    formatVersion: 1,
    installationId: 'integration-test',
    backupId: randomUUID(),
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    consistency: 'coordinated-maintenance',
    applicationVersion: 'test',
    database: {
      name: source.database,
      serverVersion: version.server_version,
      dumpVersion: fixture.runPostgresTool('pg_dump', source.database, ['--version']).toString().trim(),
      migrations: history.map((row) => row.migration_name),
    },
    domains: storedFiles.map(([file]) => ({ name: file.split('/')[0], files: 1, bytes: 3, references: 0 })),
    files,
  };
  const archive = join(root, 'complete.pdtbackup');
  const keyFile = join(root, 'backup.key');
  const key = randomBytes(32);
  try {
    await writeEncryptedArchive(stage, manifest, archive, key);
    await writeFile(keyFile, key.toString('hex'), { mode: 0o600 });
  } finally {
    key.fill(0);
  }

  const target = await fixture.createDatabase('recovered');
  const destination = join(root, 'recovery');
  const targetUrl = new URL(target.adminUrl);
  let restoreCalls = 0;
  const { main } = loadRecoveryCli(async (args, env) => {
    restoreCalls++;
    assert.equal(env.PGHOST, '127.0.0.1');
    assert.equal(env.PGPORT, targetUrl.port);
    assert.equal(env.PGUSER, targetUrl.username);
    assert.equal(env.PGDATABASE, target.database);
    assert.ok(env.PGPASSWORD === targetUrl.password, 'restore uses the disposable credential');
    const [dbnameFlag, database, ...options] = args;
    assert.equal(dbnameFlag, '--dbname');
    assert.equal(database, target.database);
    const dumpPath = options.pop();
    assert.equal(dumpPath, join(destination, 'database/main.dump'));
    assert.deepEqual(options, ['--exit-on-error', '--single-transaction', '--no-owner', '--no-privileges']);
    fixture.runPostgresTool('pg_restore', database, options, await readFile(dumpPath));
  });

  const restore = (folder, key = keyFile) => main([
    'restore', '--archive', archive, '--destination', folder, '--key-file', key,
  ]);
  await withEnvironment({
    PDT_RESTORE_DATABASE_URL: target.adminUrl,
    PG_RESTORE_PATH: restoreProgram,
    BACKUP_MAX_BYTES: undefined,
  }, async () => {
    const wrongKey = join(root, 'wrong.key');
    const rejected = join(root, 'invalid-key');
    await writeFile(wrongKey, randomBytes(32).toString('hex'), { mode: 0o600 });
    await assert.rejects(restore(rejected, wrongKey), /autentic|chave/i);
    await assert.rejects(stat(rejected), { code: 'ENOENT' });
    assert.equal(restoreCalls, 0, 'archive authentication precedes pg_restore');

    await restore(destination);
    assert.equal(restoreCalls, 1);
    await assert.rejects(restore(join(root, 'already-populated')), /destino vazio/);
    assert.equal(restoreCalls, 1, 'an occupied database is rejected before pg_restore');
  });

  const restoredRoots = JSON.parse(await readFile(join(destination, 'runtime/storage-roots.json'), 'utf8'));
  assert.equal(restoredRoots.PDT_STORAGE_PATH, join(destination, 'storage'));
  assert.equal(restoredRoots.uploads, join(destination, 'storage/uploads'));
  assert.deepEqual(await readFile(join(destination, 'runtime/environment.json')), recoveryEnvironment);
  for (const [file, output] of storedFiles) {
    const entry = files.find(({ path }) => path === `files/${file}`);
    assert.equal(await hashFile(join(destination, output)), entry.sha256, output);
  }
  const storageState = JSON.parse(await readFile(join(restoredRoots.PDT_STORAGE_PATH, '.pdt-storage-state.json'), 'utf8'));
  assert.equal(storageState.state, 'complete');

  const { client } = target;
  assert.deepEqual(await migrationHistory(client), history);
  const { rows } = await client.query(`
    SELECT u.id, u.email, u."identitySubject", n.message
    FROM "NotificationRecipient" r JOIN "User" u ON u.id = r."userId"
    JOIN "Notification" n ON n.id = r."notificationId"
  `);
  assert.deepEqual(rows, [{ ...user, message: notification.message }]);
  const restoredPending = await client.query(`
    SELECT p.* FROM "PendingCostCenterTypeNotification" p
    JOIN "CostCenterType" t ON t.id = p."costCenterTypeId" WHERE t.id_costcentertype_vr = 51
  `);
  assert.deepEqual(restoredPending.rows, [pending]);
  // Exercise the restored trigger, not just the migration history.
  await client.query('UPDATE "Store" SET id = 72 WHERE id = 71');
  const restoredOverride = await client.query('SELECT * FROM "ParameterValue" WHERE id = $1', [override.id]);
  assert.deepEqual(restoredOverride.rows, [{ ...override, storeId: 72, tenantKey: 'STORE:72' }]);
  await assert.rejects(client.query('DELETE FROM "Store" WHERE id = 72'), {
    code: '23503', constraint: 'ParameterValue_storeId_fkey',
  });
  await client.query('DELETE FROM "CostCenterType" WHERE id = $1', [pending.costCenterTypeId]);
  assert.equal((await client.query('SELECT 1 FROM "PendingCostCenterTypeNotification"')).rowCount, 0);
  const next = await client.query(`
    INSERT INTO "Notification" (type, title, message) VALUES ('test', 'Second notice', 'after recovery') RETURNING id
  `);
  assert.equal(next.rows[0].id, notification.id + 1, 'the sequence keeps its value');
  await assert.rejects(
    client.query('INSERT INTO "NotificationRecipient" ("notificationId", "userId") VALUES (-1, $1)', [user.id]),
    { code: '23503' },
  );

  const measured = await new StorageUsageService(
    { $queryRawUnsafe: (sql) => client.query(sql).then((result) => result.rows) },
    new ConfigService({ PDT_STORAGE_PATH: restoredRoots.PDT_STORAGE_PATH }),
  ).usage();
  assert.equal(measured.complete, true);
  assert.ok(BigInt(measured.databaseBytes) > 0n, 'measures the restored database');
}

test('backup recovery on disposable PostgreSQL 16', { timeout: 180_000 }, async (t) => {
  const temp = await realpath(tmpdir());
  const root = await mkdtemp(join(temp, 'pdt-recovery-'));
  try {
    const fixture = await createPostgresFixture();
    try {
      await fixture.migrate();
      await t.test('maintenance coordinates independent instances', async () => {
        await withEnvironment({ DATABASE_URL: fixture.adminUrl }, () => checkMaintenance(fixture.client));
      });
      await t.test('encrypted archive restores the migrated database and persistent files', async () => {
        await checkRecovery(fixture, root);
      });
    } finally {
      await fixture.close();
    }
  } finally {
    assert.equal(dirname(await realpath(root)), temp);
    await rm(root, { recursive: true, force: true });
  }
});
