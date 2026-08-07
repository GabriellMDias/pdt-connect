import type { Migration } from '@/src/database/types';

type TableColumnRow = {
  name: string;
};

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v30]';

export const migration030AddIncomingInvoicePalletQuantity: Migration = {
  version: 30,
  name: 'add_incoming_invoice_pallet_quantity',
  up: async (db) => {
    const columns = await db.getAllAsync<TableColumnRow>(
      'PRAGMA table_info(incoming_invoice_conferences)',
    );
    if (columns.some((column) => column.name === 'pallet_quantity')) return;

    console.log(`${MIGRATION_LOG_PREFIX} adicionando pallet_quantity`);
    await db.execAsync(`
      ALTER TABLE incoming_invoice_conferences
        ADD COLUMN pallet_quantity INTEGER
          CHECK (
            pallet_quantity IS NULL
            OR (
              typeof(pallet_quantity) = 'integer'
              AND pallet_quantity >= 0
            )
          );
    `);
  },
};
