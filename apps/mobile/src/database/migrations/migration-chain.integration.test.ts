import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';
import {
  LATEST_MIGRATION_VERSION,
  migrations,
} from './index';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    runAsync: async (sql: string, params: unknown[] = []) => {
      const result = sqlite.prepare(sql).run(...(params as never[]));
      return {
        lastInsertRowId: Number(result.lastInsertRowid),
        changes: Number(result.changes),
      };
    },
    getFirstAsync: async (sql: string, params: unknown[] = []) =>
      (sqlite.prepare(sql).get(...(params as never[])) ?? null) as never,
    getAllAsync: async (sql: string, params: unknown[] = []) =>
      sqlite.prepare(sql).all(...(params as never[])) as never,
  } as unknown as SQLiteDatabase;
}

async function applyMigrationAtomically(
  sqlite: DatabaseSync,
  migration: Migration,
): Promise<void> {
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    await migration.up(createAdapter(sqlite));
    sqlite.exec(`PRAGMA user_version = ${migration.version}`);
    sqlite.exec('COMMIT');
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}

test('instalacao nova aplica a cadeia real e termina no schema atual sem dados artificiais', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');

  for (const migration of migrations) {
    await applyMigrationAtomically(sqlite, migration);
  }

  const version = sqlite.prepare('PRAGMA user_version').get() as {
    user_version: number;
  };
  assert.equal(Number(version.user_version), LATEST_MIGRATION_VERSION);
  for (const table of [
    'sync_outbox_events',
    'sync_jobs',
    'transmission_jobs',
    'transmission_job_items',
    'balance_entries',
    'rupture_entries',
    'exchange_entries',
    'consumption_entries',
    'breakage_entries',
    'breakage_reasons',
    'breakage_entry_dependencies',
    'loss_reasons',
    'loss_entries',
    'loss_entry_dependencies',
    'production_entries',
    'outgoing_invoice_conferences',
    'outgoing_invoice_items',
    'incoming_invoice_conferences',
    'incoming_invoice_items',
    'incoming_invoice_item_validities',
    'catalog_product_barcodes',
  ]) {
    assert.ok(
      sqlite.prepare(`
        SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?
      `).get(table),
      `tabela ausente depois da instalacao nova: ${table}`,
    );
  }
  assert.ok(
    sqlite.prepare(`
      SELECT name FROM sqlite_master
      WHERE type = 'index' AND name = 'idx_sync_outbox_retry_eligible'
    `).get(),
  );
  assert.equal(
    Number(
      (sqlite.prepare('SELECT COUNT(*) AS total FROM sync_outbox_events').get() as {
        total: number;
      }).total,
    ),
    0,
  );
  sqlite.close();
});

test('atualizar para Perda preserva os motivos de Quebra já sincronizados', async () => {
  const sqlite = new DatabaseSync(':memory:');
  for (const migration of migrations.filter((migration) => migration.version <= 38)) {
    await applyMigrationAtomically(sqlite, migration);
  }
  sqlite.exec(`
    INSERT INTO breakage_reasons VALUES (1, 'Motivo de quebra', 1, '2026-11-10', '2026-11-10');
  `);
  const lossMigration = migrations.find((migration) => migration.version === 39);
  assert.ok(lossMigration);
  await applyMigrationAtomically(sqlite, lossMigration);
  sqlite.exec(`
    INSERT INTO loss_reasons VALUES (1, 'Motivo de perda', 1, '2026-11-10', '2026-11-10');
  `);
  assert.equal(sqlite.prepare('SELECT description FROM breakage_reasons WHERE id = 1').get()?.description, 'Motivo de quebra');
  assert.equal(sqlite.prepare('SELECT description FROM loss_reasons WHERE id = 1').get()?.description, 'Motivo de perda');
  sqlite.close();
});

test('falha no meio da transacao nao preserva schema parcial nem avanca user_version', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA user_version = 20');
  const failingMigration: Migration = {
    version: 21,
    name: 'controlled_failure',
    up: async (db) => {
      await db.execAsync('CREATE TABLE should_rollback (id INTEGER PRIMARY KEY);');
      await db.execAsync('INSERT INTO should_rollback (id) VALUES (1);');
      throw new Error('controlled_migration_failure');
    },
  };

  await assert.rejects(
    applyMigrationAtomically(sqlite, failingMigration),
    /controlled_migration_failure/,
  );

  assert.equal(
    (sqlite.prepare('PRAGMA user_version').get() as { user_version: number })
      .user_version,
    20,
  );
  assert.equal(
    sqlite.prepare(`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'should_rollback'
    `).get(),
    undefined,
  );
  sqlite.close();
});
