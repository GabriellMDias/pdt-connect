// The app owns the SQL. Adapt the small async Expo interface to Node's SQLite.
function sqliteAdapter(db) {
  const bind = (values) => values.length === 1 && Array.isArray(values[0]) ? values[0] : values;
  const runTransaction = async (begin, action) => {
    db.exec(begin);
    try {
      await action(adapter);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  const adapter = {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, ...values) => db.prepare(sql).run(...bind(values)),
    getAllAsync: async (sql, ...values) => db.prepare(sql).all(...bind(values)),
    getFirstAsync: async (sql, ...values) => db.prepare(sql).get(...bind(values)) ?? null,
    withTransactionAsync: (action) => runTransaction('BEGIN', () => action()),
    withExclusiveTransactionAsync: (action) => runTransaction('BEGIN IMMEDIATE', action),
  };
  return adapter;
}

module.exports = { sqliteAdapter };
