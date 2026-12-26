// Optional parity check. Can only target the disposable container created by this process.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { root } = require('./runtime.cjs');
const { createPostgresFixture } = require('../testing/postgres.cjs');
const { collectDatabase } = require('./database.cjs');

async function main() {
  const fixture = await createPostgresFixture();
  const client = fixture.client;
  const log = console.log;
  try {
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
    console.log(`Verified PostgreSQL 16 parity: ${actual.tables.length} tables, ${actual.tables.reduce((n, t) => n+t.columns.length, 0)} columns, constraints, indexes, triggers and enums.`);
  } finally {
    console.log = log;
    await fixture.close();
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
