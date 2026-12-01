// Disposable infrastructure only. No environment URLs or existing databases are accepted.
const { execFileSync, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { randomUUID, randomBytes } = require('node:crypto');
const { createRequire } = require('node:module');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
const docker = (args) => {
  try { return execFileSync('docker', args, { encoding: 'utf8', timeout: 60000 }).trim(); }
  catch { throw new Error(`Disposable PostgreSQL: docker ${args[0]} failed. Check the local Docker engine; no existing database URL is accepted.`); }
};

async function createPostgresFixture() {
  let container, client;
  const additionalClients = new Set();
  const database = `pdt_test_${randomUUID().replaceAll('-', '')}`;
  const databases = new Set([database]);
  const password = randomBytes(24).toString('hex');
  try {
    container = docker(['run', '--rm', '--detach', '--label', 'pdt.testing=disposable', '--name', database,
      '--env', `POSTGRES_PASSWORD=${password}`, '--env', `POSTGRES_DB=${database}`,
      '--publish', '127.0.0.1::5432', 'postgres:16']);
    if (!/^[a-f0-9]{64}$/.test(container)) throw new Error('Unexpected disposable container ID');
    const port = Number(docker(['port', container, '5432/tcp']).split(':').at(-1));
    const url = (user, name = database) => `postgresql://${user}:${password}@127.0.0.1:${port}/${name}`;
    const { Client } = apiRequire('pg');
    for (let attempt = 0; attempt < 30; attempt++) {
      client = new Client({ connectionString: url('postgres'), connectionTimeoutMillis: 1000 });
      try { await client.connect(); break; }
      catch (error) { await client.end(); client = null; if (attempt === 29) throw new Error('Disposable PostgreSQL did not become ready'); await new Promise((resolve) => setTimeout(resolve, 500)); }
    }
    const actual = await client.query('SELECT current_database() AS database');
    if (actual.rows[0].database !== database) throw new Error('Unexpected disposable database identity');
    let closed = false;
    const fixture = {
      client, adminUrl: url('postgres'), runtimeUrl: url('pdt_runtime'), catalogUrl: url('pdt_catalog'),
      async createDatabase(purpose) {
        if (closed) throw new Error('Disposable PostgreSQL fixture already closed');
        if (typeof purpose !== 'string' || !/^[a-z][a-z0-9_]{0,11}$/.test(purpose)) throw new Error('Disposable database purpose must be a short local identifier');
        const name = `${database}_${purpose}`;
        await client.query(`CREATE DATABASE "${name}"`);
        const extra = new Client({ connectionString: url('postgres', name), connectionTimeoutMillis: 1000 });
        additionalClients.add(extra);
        await extra.connect();
        if ((await extra.query('SELECT current_database() AS database')).rows[0].database !== name) throw new Error('Unexpected disposable database identity');
        databases.add(name);
        return { database: name, client: extra, adminUrl: url('postgres', name), runtimeUrl: url('pdt_runtime', name) };
      },
      runPostgresTool(tool, name, args, input) {
        if (closed || !databases.has(name) || !['pg_dump', 'pg_restore'].includes(tool)) {
          throw new Error('Expected a dump/restore tool and an open disposable database');
        }
        // The archive crosses the container boundary as binary stdin/stdout.
        try {
          return execFileSync('docker', ['exec', '--interactive', '--user', 'postgres', container,
            tool, ...args, '--host', '/var/run/postgresql', '--username', 'postgres', '--no-password', '--dbname', name], {
            input, stdio: ['pipe', 'pipe', 'pipe'], timeout: 30000, maxBuffer: 8 * 1024 ** 2,
          });
        } catch (error) {
          throw new Error(`Disposable PostgreSQL: ${tool} failed (${error.code ?? error.signal ?? error.status})`);
        }
      },
      async deployMigrations(migrationsPath) {
        if (closed) throw new Error('Disposable PostgreSQL fixture already closed');
        try {
          await promisify(execFile)(process.execPath, [apiRequire.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--config', 'prisma.disposable.config.ts'], {
            cwd: path.join(root, 'apps/api'),
            env: { ...process.env, PDT_TEST_DATABASE_URL: url('postgres'), PDT_TEST_MIGRATIONS_PATH: migrationsPath },
            timeout: 120000, maxBuffer: 2*1024*1024,
          });
        } catch { throw new Error('Prisma migrate deploy failed in the disposable database; no existing database was selected'); }
      },
      async migrate() {
        await fixture.deployMigrations();
        await client.query(`
          CREATE ROLE pdt_runtime LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
          CREATE ROLE pdt_catalog LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
          GRANT USAGE ON SCHEMA public TO pdt_runtime, pdt_catalog;
          GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO pdt_runtime;
          GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO pdt_runtime;
          GRANT SELECT ON ALL TABLES IN SCHEMA public TO pdt_catalog;
          ALTER ROLE pdt_catalog SET default_transaction_read_only = on;
        `);
      },
      async close() {
        if (closed) return; closed = true;
        try { await Promise.all([client, ...additionalClients].map((connection) => connection.end())); }
        finally { docker(['rm', '--force', container]); }
      },
    };
    return fixture;
  } catch (error) {
    try { await client?.end(); } finally { if (container && /^[a-f0-9]{64}$/.test(container)) docker(['rm', '--force', container]); }
    throw error;
  }
}

async function withEnvironment(values, action) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  try { return await action(); }
  finally { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
}
module.exports = { createPostgresFixture, withEnvironment, root, apiRequire };
