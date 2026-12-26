const fs = require('node:fs');
const path = require('node:path');
let DatabaseSync;
try { ({ DatabaseSync } = require('node:sqlite')); }
catch { throw new Error('Documentation tooling requires Node.js 24 with node:sqlite. Production runtime requirements are unchanged.'); }
const { root, apiRequire, loadSource } = require('./runtime.cjs');
const { sqliteAdapter } = require('../testing/sqlite.cjs');

function sqliteCatalog(db, store) {
  const tables = db.prepare("SELECT name, sql FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
  return tables.map(({ name, sql }) => ({
    store, schema: 'main', name, definition: sql,
    columns: db.prepare('SELECT * FROM pragma_table_info(?)').all(name).map((c) => ({
      name: c.name, type: c.type, nullable: !c.notnull && !c.pk, default: c.dflt_value, primary: !!c.pk,
    })),
    foreignKeys: db.prepare('SELECT * FROM pragma_foreign_key_list(?)').all(name),
    objects: db.prepare("SELECT name, type, sql AS definition FROM sqlite_schema WHERE tbl_name=? AND type IN ('index','trigger') ORDER BY name").all(name),
  }));
}

async function collectDatabase({ postgres } = {}) {
  const { PGlite } = apiRequire('@electric-sql/pglite');
  const pg = postgres ?? new PGlite(); // Default: in-memory, no DATABASE_URL or network.
  const mobile = new DatabaseSync(':memory:');
  const display = new DatabaseSync(':memory:');
  try {
    const migrations = path.join(root, 'apps/api/prisma/migrations');
    for (const directory of fs.readdirSync(migrations).sort()) {
      const file = path.join(migrations, directory, 'migration.sql');
      if (fs.existsSync(file)) await pg.exec(fs.readFileSync(file, 'utf8'));
    }
    // Execute the real bootstrap against the isolated SQL executor, without its real providers.
    const { PdtConnectBootstrapService } = loadSource('apps/api/src/db/pg/pdtconnect.bootstrap.service.ts', { mocks: {
      '@nestjs/common': { Injectable: () => (target) => target, Optional: () => () => {}, Logger: class { log() {} } },
      '../../backup/backup-coordination.service': { BackupCoordinationService: class {} },
      './pg.service': { PgService: class {} },
    } });
    const bootstrap = new PdtConnectBootstrapService({ transaction: (action) => action({ query: async (sql, values) =>
      values?.length ? pg.query(sql, values) : (await pg.exec(sql)).at(-1) }) });
    // Call the implementation directly: do not let an inherited production flag omit tables.
    const previous = process.env.PDTCONNECT_BOOTSTRAP;
    process.env.PDTCONNECT_BOOTSTRAP = 'true';
    try { await bootstrap.onApplicationBootstrap(); }
    finally { if (previous === undefined) delete process.env.PDTCONNECT_BOOTSTRAP; else process.env.PDTCONNECT_BOOTSTRAP = previous; }

    const tables = (await pg.query(`SELECT n.nspname AS schema, c.relname AS name
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE c.relkind='r' AND n.nspname IN ('public','pdtconnect') ORDER BY 1,2`)).rows;
    // Foreign keys already appear as constraints. Omit PostgreSQL's internal triggers.
    const triggers = (await pg.query(`SELECT n.nspname AS schema, c.relname AS relation,
      t.tgname AS name, pg_get_triggerdef(t.oid) AS definition
      FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname IN ('public','pdtconnect') AND NOT t.tgisinternal ORDER BY t.tgname`)).rows;
    const result = [];
    for (const table of tables) {
      const params = [table.schema, table.name];
      const columns = (await pg.query(`SELECT a.attname AS name, format_type(a.atttypid,a.atttypmod) AS type,
        NOT a.attnotnull AS nullable, pg_get_expr(d.adbin,d.adrelid) AS "default",
        EXISTS(SELECT 1 FROM pg_constraint k WHERE k.conrelid=c.oid AND k.contype='p' AND a.attnum=ANY(k.conkey)) AS primary
        FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
        LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
        WHERE n.nspname=$1 AND c.relname=$2 AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`, params)).rows;
      const objects = (await pg.query(`SELECT k.conname AS name, pg_get_constraintdef(k.oid) AS definition
        FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname=$1 AND c.relname=$2
        UNION ALL SELECT indexname, indexdef FROM pg_indexes WHERE schemaname=$1 AND tablename=$2 ORDER BY 1,2`, params)).rows;
      const attached = triggers.filter(t => t.schema === table.schema && t.relation === table.name);
      if (attached.length) table.triggers = attached.map(({ name, definition }) => ({ name, definition }));
      result.push({ store: table.schema === 'public' ? 'api' : 'integration', ...table, columns, objects });
    }
    const { migrations: mobileMigrations } = loadSource('apps/mobile/src/database/migrations/index.ts', { aliases: { '@/': 'apps/mobile/' } });
    for (const migration of mobileMigrations) await migration.up(sqliteAdapter(mobile));
    const productDb = loadSource('apps/pdt-display/src/content/product-database.ts', { mocks: {
      'expo-sqlite': { openDatabaseAsync: async () => sqliteAdapter(display) },
      'expo-file-system': { File: class {} },
      '../storage': { contentAddressedProductImagePath: () => { throw new Error('Documentation must not access files'); } },
    } });
    await productDb.loadActiveProductSnapshot();
    result.push(...sqliteCatalog(mobile, 'mobile'), ...sqliteCatalog(display, 'display'));
    const enums = (await pg.query(`SELECT n.nspname AS schema, t.typname AS name, e.enumlabel AS value
      FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid JOIN pg_namespace n ON n.oid=t.typnamespace
      ORDER BY n.nspname,t.typname,e.enumsortorder`)).rows;
    return { tables: result, enums, mobileMigrationVersion: mobileMigrations.at(-1).version };
  } finally { mobile.close(); display.close(); if (!postgres) await pg.close(); }
}

module.exports = { collectDatabase };
