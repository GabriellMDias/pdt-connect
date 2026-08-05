import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration022CreateOutgoingInvoiceFoundation } from './022-outgoing-invoice-foundation';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
  } as unknown as SQLiteDatabase;
}

test('migration 022 preserva zeros à esquerda e restringe a senha a dígitos', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);');
  sqlite.exec('INSERT INTO auth_users (id) VALUES (1);');
  await migration022CreateOutgoingInvoiceFoundation.up(createAdapter(sqlite));

  const insert = sqlite.prepare(`
    INSERT INTO outgoing_invoice_conferences (
      id,
      user_id,
      store_id,
      invoice_password,
      transmission_status,
      created_at,
      updated_at
    )
    VALUES (?, 1, 1, ?, 'pending', '2026-08-03T00:00:00.000Z', '2026-08-03T00:00:00.000Z')
  `);

  insert.run('valid-leading-zero', '00123');

  const row = sqlite.prepare(`
    SELECT invoice_password, transmission_status
    FROM outgoing_invoice_conferences
    WHERE id = 'valid-leading-zero'
  `).get() as { invoice_password: string; transmission_status: string };

  assert.equal(row.invoice_password, '00123');
  assert.equal(typeof row.invoice_password, 'string');
  assert.equal(row.transmission_status, 'pending');
  assert.throws(() => insert.run('invalid-empty', ''), /CHECK constraint failed/);
  assert.throws(() => insert.run('invalid-characters', '12A3'), /CHECK constraint failed/);

  sqlite.close();
});
