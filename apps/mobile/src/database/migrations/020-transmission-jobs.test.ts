import assert from 'node:assert/strict';
import test from 'node:test';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration020CreateTransmissionJobs } from './020-transmission-jobs';

test('migration 020 cria jobs e itens que referenciam a outbox sem duplicar payload', async () => {
  const executed: string[] = [];
  const db = {
    execAsync: async (sql: string) => executed.push(sql),
  } as unknown as SQLiteDatabase;

  await migration020CreateTransmissionJobs.up(db);
  const sql = executed.join('\n');

  assert.match(sql, /CREATE TABLE IF NOT EXISTS transmission_jobs/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS transmission_job_items/);
  assert.match(sql, /FOREIGN KEY \(event_id\) REFERENCES sync_outbox_events/);
  assert.match(sql, /uq_transmission_jobs_active_installation/);
  assert.match(sql, /uq_transmission_active_event/);
  assert.doesNotMatch(sql, /payload_json/);
});
