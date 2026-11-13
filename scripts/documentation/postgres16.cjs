// Optional parity check. Can only target the disposable container created by this process.
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { root, apiRequire } = require('./runtime.cjs');
const { collectDatabase } = require('./database.cjs');
const docker = (args) => execFileSync('docker', args, { encoding: 'utf8', timeout: 60000 }).trim();

async function main() {
  let container, client;
  const log = console.log;
  try {
    container = docker(['run', '--rm', '--detach', '--label', 'pdt.documentation=validation',
      '--name', `pdt-docs-${randomUUID().slice(0, 12)}`, '--env', 'POSTGRES_PASSWORD=pdt_docs_disposable',
      '--env', 'POSTGRES_DB=pdt_docs', '--publish', '127.0.0.1::5432', 'postgres:16']);
    if (!/^[a-f0-9]{64}$/.test(container)) throw new Error('Unexpected disposable container ID');
    const port = Number(docker(['port', container, '5432/tcp']).split(':').at(-1));
    const { Client } = apiRequire('pg');
    for (let attempt = 0; attempt < 30; attempt++) {
      client = new Client({ host: '127.0.0.1', port, user: 'postgres', password: 'pdt_docs_disposable', database: 'pdt_docs', connectionTimeoutMillis: 1000 });
      try { await client.connect(); break; }
      catch (error) { await client.end(); client = null; if (attempt === 29) throw error; await new Promise((resolve) => setTimeout(resolve, 500)); }
    }
    const postgres = {
      query: (sql, values) => client.query(sql, values),
      exec: async (sql) => { const result = await client.query(sql); return Array.isArray(result) ? result : [result]; },
    };
    console.log = () => {};
    const actual = await collectDatabase({ postgres });
    console.log = log;
    const expected = JSON.parse(fs.readFileSync(path.join(root, 'docs/references/database/schema.json'), 'utf8'));
    // node:sqlite returns rows with a null prototype; compare the serialized reference contract.
    assert.deepStrictEqual(JSON.parse(JSON.stringify(actual)), expected, 'Generated schema differs from PostgreSQL 16 / actual SQLite initializers');
    console.log(`Verified PostgreSQL 16 parity: ${actual.tables.length} tables, ${actual.tables.reduce((n, t) => n+t.columns.length, 0)} columns, constraints, indexes and enums.`);
  } finally {
    console.log = log;
    if (client) await client.end();
    if (container && /^[a-f0-9]{64}$/.test(container)) docker(['rm', '--force', container]);
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
