import type { Migration } from '@/src/database/types';

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v28]';

type TableColumnRow = {
  name: string;
};

export const migration028RenameIncomingInvoicePassword: Migration = {
  version: 28,
  name: 'rename_incoming_invoice_password',
  up: async (db) => {
    const columns = await db.getAllAsync<TableColumnRow>(
      'PRAGMA table_info(incoming_invoice_conferences)',
    );
    const hasInvoicePassword = columns.some(
      (column) => column.name === 'invoice_password',
    );
    const hasInvoiceNumber = columns.some(
      (column) => column.name === 'invoice_number',
    );

    if (!hasInvoicePassword && hasInvoiceNumber) {
      console.log(`${MIGRATION_LOG_PREFIX} renomeando invoice_number para invoice_password`);
      await db.execAsync(`
        ALTER TABLE incoming_invoice_conferences
          RENAME COLUMN invoice_number TO invoice_password;
      `);
    }
  },
};
