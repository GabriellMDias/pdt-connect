import type { Migration } from '@/src/database/types';

export const migration038CreateBreakageFoundation: Migration = {
  version: 38,
  name: 'create_breakage_foundation',
  up: (db) => createStockWriteOffTables(db, 'breakage'),
};

export async function createStockWriteOffTables(
  db: Parameters<Migration['up']>[0],
  routine: 'breakage' | 'loss',
) {
    await db.execAsync(`
      CREATE TABLE ${routine}_reasons (
        id INTEGER PRIMARY KEY NOT NULL,
        description TEXT NOT NULL,
        active_status INTEGER NOT NULL CHECK (active_status IN (0, 1)),
        synced_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE ${routine}_entries (
        local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        event_id TEXT NOT NULL UNIQUE,
        user_id INTEGER NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
        store_id INTEGER NOT NULL,
        reason_id INTEGER NOT NULL,
        reason_description TEXT NOT NULL,
        product_id INTEGER NOT NULL,
        barcode TEXT,
        product_description TEXT NOT NULL,
        movement_date TEXT NOT NULL,
        observation TEXT NOT NULL,
        movement_type TEXT NOT NULL CHECK (movement_type IN ('add', 'remove')),
        quantity_input REAL NOT NULL CHECK (quantity_input > 0),
        package_count INTEGER NOT NULL CHECK (package_count > 0),
        total_quantity REAL NOT NULL CHECK (total_quantity > 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX idx_${routine}_entries_list ON ${routine}_entries (user_id, store_id, created_at DESC);
      CREATE INDEX idx_${routine}_entries_key
        ON ${routine}_entries (user_id, store_id, product_id, reason_id, movement_date, local_id DESC);
      CREATE TABLE ${routine}_entry_dependencies (
        removal_event_id TEXT NOT NULL REFERENCES ${routine}_entries(event_id) ON DELETE CASCADE,
        addition_event_id TEXT NOT NULL REFERENCES ${routine}_entries(event_id) ON DELETE CASCADE,
        PRIMARY KEY (removal_event_id, addition_event_id)
      );
      CREATE INDEX idx_${routine}_dependencies_addition ON ${routine}_entry_dependencies (addition_event_id);
    `);
}
