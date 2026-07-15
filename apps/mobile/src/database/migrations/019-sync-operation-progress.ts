import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';
import { migration018AddSyncJobCancellation } from '@/src/database/migrations/018-sync-job-cancellation';

type TableInfoRow = { name: string };

async function hasColumn(
  db: SQLiteDatabase,
  tableName: string,
  columnName: string,
): Promise<boolean> {
  const rows = await db.getAllAsync<TableInfoRow>(`PRAGMA table_info(${tableName})`);
  return rows.some((row) => row.name === columnName);
}

export const migration019AddSyncOperationProgress: Migration = {
  version: 19,
  name: 'add_sync_operation_progress_and_manual_trigger',
  up: async (db) => {
    const existingTable = await db.getFirstAsync<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sync_jobs' LIMIT 1`,
    );
    if (!existingTable) {
      await migration018AddSyncJobCancellation.up(db);
    }

    if (!(await hasColumn(db, 'sync_jobs', 'trigger_source'))) {
      await db.execAsync(
        "ALTER TABLE sync_jobs ADD COLUMN trigger_source TEXT NOT NULL DEFAULT 'user' CHECK (trigger_source = 'user');",
      );
    }
    if (!(await hasColumn(db, 'sync_jobs', 'operation_progress_json'))) {
      await db.execAsync(
        "ALTER TABLE sync_jobs ADD COLUMN operation_progress_json TEXT NOT NULL DEFAULT '[]';",
      );
    }
  },
};
