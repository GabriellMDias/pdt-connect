import assert from 'node:assert/strict';
import test from 'node:test';
import { migrations } from '@/src/database/migrations';
import { KNOWN_SCHEMA_REPAIR_PLANS } from './schema-repair-policy';

test('reparo de drift usa migrations explicitas que recompõem o schema atual', () => {
  assert.deepEqual(KNOWN_SCHEMA_REPAIR_PLANS, [
    {
      table: 'sync_jobs',
      migrationNames: ['add_sync_operation_progress_and_manual_trigger'],
    },
    {
      table: 'transmission_jobs',
      migrationNames: [
        'create_persisted_transmission_jobs',
        'recover_unconfirmed_outbox_events',
      ],
    },
  ]);

  for (const plan of KNOWN_SCHEMA_REPAIR_PLANS) {
    for (const migrationName of plan.migrationNames) {
      assert.equal(
        migrations.some((migration) => migration.name === migrationName),
        true,
      );
    }
  }
});
