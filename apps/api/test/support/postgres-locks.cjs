const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

async function waitForBlockedRuntimeTransactions(client, expected) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const { rows: [activity] } = await client.query(`
      SELECT COUNT(*)::int AS count FROM pg_stat_activity
      WHERE datname = current_database() AND usename = 'pdt_runtime'
        AND wait_event_type = 'Lock' AND cardinality(pg_blocking_pids(pid)) > 0
    `);
    if (activity.count === expected) return;
    await delay(25);
  }
  assert.fail(`expected ${expected} blocked runtime transactions in PostgreSQL`);
}

module.exports = { waitForBlockedRuntimeTransactions };
