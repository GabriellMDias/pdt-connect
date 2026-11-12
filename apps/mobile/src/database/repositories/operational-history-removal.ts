import type { DatabaseExecutor } from '@/src/database/types';
import { recoverTransmissionStateInExecutor } from '@/src/database/repositories/transmission-recovery';

export const operationalHistoryTables = {
  rupture: 'rupture_entries',
  troca: 'exchange_entries',
  consumo: 'consumption_entries',
  producao: 'production_entries',
  balanco: 'balance_entries',
  quebra: 'breakage_entries',
  perda: 'loss_entries',
} as const;

export type OperationalHistoryTable = typeof operationalHistoryTables[keyof typeof operationalHistoryTables];

export async function deleteOperationalHistoryInExecutor(
  executor: DatabaseExecutor,
  table: OperationalHistoryTable,
  eventIds: readonly string[],
  nowIso = new Date().toISOString(),
): Promise<{ deletedEntries: number; deletedOutboxEvents: number }> {
  let deletedEntries = 0;
  let deletedOutboxEvents = 0;

  for (let offset = 0; offset < eventIds.length; offset += 250) {
    const ids = eventIds.slice(offset, offset + 250);
    const placeholders = ids.map(() => '?').join(', ');
    const cancellable = await executor.getAllAsync<{ event_id: string }>(
      `
        SELECT outbox.event_id
        FROM sync_outbox_events outbox
        JOIN ${table} entry ON entry.event_id = outbox.event_id
        WHERE entry.event_id IN (${placeholders})
          AND outbox.status = 'pending' AND outbox.attempt_count = 0
          AND NOT EXISTS (
            SELECT 1
            FROM sync_outbox_events dependent,
              json_each(dependent.payload_json, '$.dependsOnEventIds') dependency
            WHERE dependency.value = outbox.event_id
              AND dependent.status <> 'success'
          )
      `,
      ids,
    );

    const removed = await executor.runAsync(
      `DELETE FROM ${table} WHERE event_id IN (${placeholders})`,
      ids,
    );
    deletedEntries += removed.changes;

    // Exclusive SQLite transactions may use a connection without foreign keys enabled.
    if (table === 'breakage_entries' || table === 'loss_entries') {
      const dependencies = table === 'breakage_entries'
        ? 'breakage_entry_dependencies'
        : 'loss_entry_dependencies';
      await executor.runAsync(
        `DELETE FROM ${dependencies}
         WHERE removal_event_id IN (${placeholders}) OR addition_event_id IN (${placeholders})`,
        [...ids, ...ids],
      );
    }

    const cancelledIds = cancellable.map((row) => row.event_id);
    if (cancelledIds.length > 0) {
      const cancelledPlaceholders = cancelledIds.map(() => '?').join(', ');
      await executor.runAsync(
        `DELETE FROM transmission_job_items WHERE event_id IN (${cancelledPlaceholders})`,
        cancelledIds,
      );
      const cancelled = await executor.runAsync(
        `DELETE FROM sync_outbox_events WHERE event_id IN (${cancelledPlaceholders})
         AND status = 'pending' AND attempt_count = 0`,
        cancelledIds,
      );
      deletedOutboxEvents += cancelled.changes;
    }
  }

  // Attempted events and their immutable payloads remain available for ACKs and retries.
  if (deletedOutboxEvents > 0) {
    await recoverTransmissionStateInExecutor(executor, nowIso);
  }

  return { deletedEntries, deletedOutboxEvents };
}
