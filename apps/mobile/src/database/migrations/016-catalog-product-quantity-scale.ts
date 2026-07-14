import type { Migration } from '@/src/database/types';

type TableInfoRow = {
  name: string;
};

export const migration016AddCatalogProductQuantityScale: Migration = {
  version: 16,
  name: 'add_catalog_product_quantity_scale',
  up: async (db) => {
    const columns = await db.getAllAsync<TableInfoRow>(
      'PRAGMA table_info(catalog_products)',
    );
    const hasQuantityScale = columns.some(
      (column) => column.name === 'quantity_scale',
    );

    if (!hasQuantityScale) {
      await db.execAsync(`
        ALTER TABLE catalog_products
        ADD COLUMN quantity_scale INTEGER NOT NULL DEFAULT 0;
      `);
    }

    await db.execAsync(`
      UPDATE catalog_products
      SET quantity_scale = 3
      WHERE decimal_allowed = 1 AND quantity_scale = 0;
    `);
  },
};
