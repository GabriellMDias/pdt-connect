import type { Migration } from '@/src/database/types';

type TableColumnRow = {
  name: string;
};

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v32]';

export const migration032AddIncomingInvoiceItemTemperature: Migration = {
  version: 32,
  name: 'add_incoming_invoice_item_temperature',
  up: async (db) => {
    const columns = await db.getAllAsync<TableColumnRow>(
      'PRAGMA table_info(incoming_invoice_items)',
    );
    if (columns.some((column) => column.name === 'temperature')) return;

    console.log(`${MIGRATION_LOG_PREFIX} adicionando incoming_invoice_items.temperature`);
    await db.execAsync(`
      ALTER TABLE incoming_invoice_items
        ADD COLUMN temperature REAL;
    `);
  },
};
