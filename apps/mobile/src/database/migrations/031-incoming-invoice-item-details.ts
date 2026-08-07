import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v31]';

type TableColumnRow = {
  name: string;
};

async function addColumnIfMissing(
  db: SQLiteDatabase,
  columns: Set<string>,
  name: string,
  definition: string,
): Promise<void> {
  if (columns.has(name)) return;
  console.log(`${MIGRATION_LOG_PREFIX} adicionando incoming_invoice_items.${name}`);
  await db.execAsync(
    `ALTER TABLE incoming_invoice_items ADD COLUMN ${name} ${definition};`,
  );
}

export const migration031AddIncomingInvoiceItemDetails: Migration = {
  version: 31,
  name: 'add_incoming_invoice_item_details',
  up: async (db) => {
    const rows = await db.getAllAsync<TableColumnRow>(
      'PRAGMA table_info(incoming_invoice_items)',
    );
    const columns = new Set(rows.map((row) => row.name));

    await addColumnIfMissing(db, columns, 'packaging_description', 'TEXT');
    await addColumnIfMissing(
      db,
      columns,
      'movement_type',
      "TEXT NOT NULL DEFAULT 'add' CHECK (movement_type IN ('add', 'remove'))",
    );
    await addColumnIfMissing(
      db,
      columns,
      'box_quantity',
      "INTEGER NOT NULL DEFAULT 0 CHECK (typeof(box_quantity) = 'integer' AND box_quantity >= 0)",
    );
    await addColumnIfMissing(
      db,
      columns,
      'box_weight',
      'REAL NOT NULL DEFAULT 0 CHECK (box_weight >= 0)',
    );
    await addColumnIfMissing(db, columns, 'stock_quantity', 'REAL');
    await addColumnIfMissing(db, columns, 'sale_price', 'REAL');
    await addColumnIfMissing(db, columns, 'average_cost_with_tax', 'REAL');
  },
};
