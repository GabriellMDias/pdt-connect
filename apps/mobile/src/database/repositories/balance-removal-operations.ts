import type { DatabaseExecutor } from '@/src/database/types';
import { recoverTransmissionStateInExecutor } from '@/src/database/repositories/transmission-recovery';

export type RemovableBalanceOutboxRow = {
  event_id: string;
  status: 'pending' | 'sending' | 'success' | 'failed' | null;
  attempt_count: number | null;
};

export function assertBalanceEventCanBeRemoved(
  row: RemovableBalanceOutboxRow,
): void {
  // A legacy entry may predate the outbox. With no event to retry, deleting
  // that local-only row cannot hide an uncertain server result.
  if (row.status === null) return;
  if (row.status === 'success') return;
  if (row.status === 'pending' && Number(row.attempt_count) === 0) return;
  throw new Error(
    'Esta coleta possui uma transmissão sem confirmação e foi preservada para uma nova tentativa segura.',
  );
}

export async function deleteBalanceEntryWithOutboxInExecutor(
  transaction: DatabaseExecutor,
  eventId: string,
  nowIso: string,
): Promise<void> {
  const outbox = await transaction.getFirstAsync<RemovableBalanceOutboxRow>(
    `
      SELECT event_id, status, attempt_count
      FROM sync_outbox_events
      WHERE event_id = ? AND event_type = 'balance.item.recorded'
      LIMIT 1
    `,
    [eventId],
  );
  if (outbox) assertBalanceEventCanBeRemoved(outbox);

  await transaction.runAsync('DELETE FROM balance_entries WHERE event_id = ?', [eventId]);
  if (!outbox || outbox.status === 'success') return;

  await transaction.runAsync(
    `DELETE FROM sync_outbox_events WHERE event_id = ? AND status = 'pending' AND attempt_count = 0`,
    [eventId],
  );
  await recoverTransmissionStateInExecutor(transaction, nowIso);
}
