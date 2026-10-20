// Uses an ISOLATED disposable PostgreSQL cluster, never DATABASE_URL from .env.
// PDT_TEST_POSTGRES_BIN must identify the directory containing initdb/pg_ctl/pg_dump/pg_restore.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, mkdir, writeFile, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { promisify } = require('node:util');
const { execFile, spawn } = require('node:child_process');
const { createServer } = require('node:net');
const { randomBytes } = require('node:crypto');
const { Pool } = require('pg');
const exec = promisify(execFile);
require('ts-node').register({ project: resolve(__dirname, '../tsconfig.json'), transpileOnly: true });
const { BackupCoordinationService } = require('../src/backup/backup-coordination.service.ts');
const { writeEncryptedArchive, extractEncryptedArchive, hashFile } = require('../src/backup/backup-archive.ts');
const { postgresEnvironment } = require('../src/backup/postgres-tools.ts');
const { main, restoreEmptyDatabase } = require('../src/backup/backup-cli.ts');
const { StorageUsageService } = require('../src/storage/storage-usage.service.ts');
const { ConfigService } = require('@nestjs/config');

test('PostgreSQL backup/restore and cross-instance maintenance against an isolated cluster', { skip: !process.env.PDT_TEST_POSTGRES_BIN, timeout: 120_000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'pdt-postgres-backup-'));
  const bin = process.env.PDT_TEST_POSTGRES_BIN;
  const command = (name) => join(bin, process.platform === 'win32' ? `${name}.exe` : name);
  const data = join(root, 'cluster');
  const run = (name, args, options = {}) => exec(command(name), args, { windowsHide: true, ...options });
  // On Windows the postmaster can inherit pg_ctl's pipe handles after pg_ctl exits.
  const control = (args) => new Promise((yes, no) => {
    const child = spawn(command('pg_ctl'), args, { stdio: 'ignore', windowsHide: true });
    child.on('error', no); child.on('exit', (code) => code === 0 ? yes() : no(new Error('Isolated pg_ctl failed.')));
  });
  const port = await new Promise((yes, no) => { const server = createServer(); server.on('error', no); server.listen(0, '127.0.0.1', () => { const value = server.address().port; server.close(() => yes(value)); }); });
  const oldUrl = process.env.DATABASE_URL;
  const oldRestoreUrl = process.env.PDT_RESTORE_DATABASE_URL;
  const oldRestorePath = process.env.PG_RESTORE_PATH;
  const baseUrl = `postgresql://backup_test@127.0.0.1:${port}`;
  const pool = new Pool({ connectionString: `${baseUrl}/postgres` });
  const first = new BackupCoordinationService();
  const second = new BackupCoordinationService();
  let started = false;
  let reader, exclusive, releaseReader, releaseExclusive;
  const exclusiveRelease = new Promise((yes) => { releaseExclusive = yes; });
  try {
    await run('initdb', ['-D', data, '--username=backup_test', '--auth=trust', '--encoding=UTF8', '--no-locale']);
    await control(['-D', data, '-l', join(root, 'postgres.log'), '-o', `-h 127.0.0.1 -p ${port}`, '-w', 'start']);
    started = true;
    await pool.query('CREATE DATABASE source'); await pool.query('CREATE DATABASE recovered');
    const sourceUrl = `${baseUrl}/source`;
    const source = new Pool({ connectionString: sourceUrl });
    try { await source.query('CREATE TABLE fixture(id serial PRIMARY KEY, content text NOT NULL)'); await source.query('INSERT INTO fixture(content) VALUES ($1)', ['synthetic recovery fixture']); } finally { await source.end(); }
    process.env.DATABASE_URL = sourceUrl;

    let readerEntered;
    const readerReady = new Promise((yes) => { readerEntered = yes; });
    reader = first.withShared(async () => { readerEntered(); await new Promise((yes) => { releaseReader = yes; }); });
    await readerReady;
    let exclusiveEntered = false;
    exclusive = second.withExclusive(async () => { exclusiveEntered = true; await exclusiveRelease; });
    // Wait until the second session owns the maintenance-intent lock.
    for (let i = 0; i < 100; i++) {
      const locks = await pool.query('SELECT COUNT(*)::int AS count FROM pg_locks WHERE locktype=$1 AND classid=$2::oid AND objid=1 AND mode=$3 AND granted', ['advisory', '764903', 'ExclusiveLock']);
      if (locks.rows[0].count) break;
      await new Promise((yes) => setTimeout(yes, 10));
    }
    assert.equal(exclusiveEntered, false, 'backup waits for an in-flight writer');
    await assert.rejects(first.withShared(async () => assert.fail('new writer entered maintenance')), /Backup em preparação/);
    releaseReader(); await reader;
    for (let i = 0; i < 100 && !exclusiveEntered; i++) await new Promise((yes) => setTimeout(yes, 10));
    assert.equal(exclusiveEntered, true);
    await assert.rejects(first.withShared(async () => {}), /Backup em preparação/);
    releaseExclusive(); await exclusive;
    await first.withShared(async () => {});
    // Manual HTTP/job execution can upgrade its own shared lease without deadlocking.
    await first.withShared(() => first.withExclusive(async () => {}));
    await assert.rejects(first.withExclusive(async () => { throw new Error('synthetic failure'); }), /synthetic failure/);
    await second.withShared(async () => {});

    const stage = join(root, 'stage'); await mkdir(join(stage, 'database'), { recursive: true }); await mkdir(join(stage, 'runtime'));
    const dump = join(stage, 'database/main.dump');
    await run('pg_dump', ['-F', 'c', '-f', dump], { env: postgresEnvironment(sourceUrl) });
    await writeFile(join(stage, 'runtime/environment.json'), '{}');
    const { randomUUID } = require('node:crypto');
    const files = [];
    for (const path of ['database/main.dump', 'runtime/environment.json']) files.push({ path, size: (await readFile(join(stage, path))).length, sha256: await hashFile(join(stage, path)) });
    const manifest = { formatVersion: 1, installationId: 'integration-test', backupId: randomUUID(), startedAt: new Date().toISOString(), completedAt: new Date().toISOString(), consistency: 'coordinated-maintenance', applicationVersion: 'test', database: { name: 'source', serverVersion: '16', dumpVersion: '16', migrations: [] }, domains: [], files };
    const key = randomBytes(32); const archive = join(root, 'complete.pdtbackup');
    await writeEncryptedArchive(stage, manifest, archive, key);
    const targetUrl = `${baseUrl}/recovered`;
    await writeFile(join(root, 'backup.key'), key.toString('hex'));
    process.env.PDT_RESTORE_DATABASE_URL = targetUrl;
    process.env.PG_RESTORE_PATH = command('pg_restore');
    await main(['restore', '--archive', archive, '--destination', join(root, 'recovery'), '--key-file', join(root, 'backup.key')]);
    const restoredRoots = JSON.parse(await readFile(join(root, 'recovery/runtime/storage-roots.json'), 'utf8'));
    assert.equal(restoredRoots.uploads, join(root, 'recovery/storage/uploads'));
    const target = new Pool({ connectionString: targetUrl });
    try {
      assert.deepEqual((await target.query('SELECT content FROM fixture')).rows, [{ content: 'synthetic recovery fixture' }]);
      assert.equal((await target.query("INSERT INTO fixture(content) VALUES ('second') RETURNING id")).rows[0].id, 2, 'sequences are restored');
      const measured = await new StorageUsageService({ $queryRawUnsafe: (sql) => target.query(sql).then((result) => result.rows) }, new ConfigService({ PDT_STORAGE_PATH: restoredRoots.PDT_STORAGE_PATH })).usage();
      assert.equal(measured.complete, true);
      assert.ok(BigInt(measured.databaseBytes) > 0n, 'reports real physical size from the restored database');
    } finally { await target.end(); }
    await assert.rejects(restoreEmptyDatabase(targetUrl, dump, command('pg_restore')), /destino vazio/);
  } finally {
    releaseReader?.(); releaseExclusive();
    await Promise.allSettled([reader, exclusive].filter(Boolean));
    if (oldUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldUrl;
    if (oldRestoreUrl === undefined) delete process.env.PDT_RESTORE_DATABASE_URL; else process.env.PDT_RESTORE_DATABASE_URL = oldRestoreUrl;
    if (oldRestorePath === undefined) delete process.env.PG_RESTORE_PATH; else process.env.PG_RESTORE_PATH = oldRestorePath;
    await Promise.all([first.onModuleDestroy(), second.onModuleDestroy(), pool.end()]);
    if (started) await control(['-D', data, '-m', 'immediate', '-w', 'stop']);
    // root is the absolute directory created by this invocation, not a user-supplied path.
    assert.ok(resolve(root).startsWith(resolve(tmpdir()) + require('node:path').sep));
    await rm(root, { recursive: true, force: true });
  }
});
