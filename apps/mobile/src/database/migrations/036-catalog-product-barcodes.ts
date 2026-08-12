import type { Migration } from '@/src/database/types';

export const migration036CreateCatalogProductBarcodes: Migration = {
  version: 36,
  name: 'create_catalog_product_barcodes',
  up: async (db) => {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS catalog_product_barcodes (
        store_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        barcode TEXT NOT NULL,
        PRIMARY KEY (store_id, product_id, barcode),
        FOREIGN KEY (store_id, product_id)
          REFERENCES catalog_products (store_id, id)
          ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_catalog_product_barcodes_lookup
        ON catalog_product_barcodes (store_id, barcode, product_id);

      INSERT OR IGNORE INTO catalog_product_barcodes (
        store_id,
        product_id,
        barcode
      )
      SELECT
        store_id,
        id,
        trim(barcode)
      FROM catalog_products
      WHERE barcode IS NOT NULL
        AND trim(barcode) <> '';
    `);
  },
};
