const { waitForBlockedRuntimeTransactions } = require('./postgres-locks.cjs');

async function raceVrAllocation(erp, observer, first, second) {
  const pending = [];
  await erp.client.query('BEGIN');
  try {
    // Allow both uncoordinated writers to read the same maximum, but hold INSERT.
    await erp.client.query('LOCK TABLE tipocentrocusto IN SHARE MODE');
    for (const send of [first, second]) {
      const operation = Promise.resolve().then(send);
      pending.push(operation);
      // Observe failures without losing them while the fixture owns the barrier.
      operation.catch(() => {});
      await waitForBlockedRuntimeTransactions(observer, pending.length, erp.database);
    }
  } finally {
    await erp.client.query('ROLLBACK');
    await Promise.allSettled(pending);
  }
  return Promise.all(pending);
}

module.exports = { raceVrAllocation };
