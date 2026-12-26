const { waitForBlockedRuntimeTransactions } = require('./postgres-locks.cjs');

// Hold the first row change until PostgreSQL also sees the competing writer.
// The fixture lock is independent of the release channel lock in the API.
async function raceReleaseWrites(client, first, second) {
  await client.query(`
    CREATE FUNCTION synthetic_hold_release() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      PERFORM pg_advisory_xact_lock(780156);
      IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
      RETURN NEW;
    END;
    $$;
    CREATE TRIGGER synthetic_hold_release
    BEFORE INSERT OR UPDATE OR DELETE ON "MobileAppRelease"
    FOR EACH ROW EXECUTE FUNCTION synthetic_hold_release();
  `);
  const pending = [];
  try {
    await client.query('SELECT pg_advisory_lock(780156)');
    for (const send of [first, second]) {
      const operation = Promise.resolve().then(send);
      pending.push(operation);
      // Keep early HTTP failures for the caller while the barrier is active.
      operation.catch(() => {});
      await waitForBlockedRuntimeTransactions(client, pending.length);
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(780156)');
    await Promise.allSettled(pending);
    await client.query(`
      DROP TRIGGER synthetic_hold_release ON "MobileAppRelease";
      DROP FUNCTION synthetic_hold_release();
    `);
  }
  return Promise.all(pending);
}

module.exports = { raceReleaseWrites };
