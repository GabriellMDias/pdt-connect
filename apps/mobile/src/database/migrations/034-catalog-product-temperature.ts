import type { Migration } from '@/src/database/types';

type TableColumnRow = {
  name: string;
};

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v34]';

export const migration034AddCatalogProductTemperature: Migration = {
  version: 34,
  name: 'add_catalog_product_temperature',
  up: async (db) => {
    const columns = await db.getAllAsync<TableColumnRow>(
      'PRAGMA table_info(catalog_products)',
    );
    if (columns.some((column) => column.name === 'temperature')) return;

    console.log(
      `${MIGRATION_LOG_PREFIX} adicionando catalog_products.temperature`,
    );
    await db.execAsync(`
      ALTER TABLE catalog_products
        ADD COLUMN temperature REAL;
    `);
  },
};
