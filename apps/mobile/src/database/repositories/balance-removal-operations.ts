import type { DatabaseExecutor } from '@/src/database/types';
import { deleteOperationalHistoryInExecutor } from '@/src/database/repositories/operational-history-removal';

export async function deleteBalanceEntryWithOutboxInExecutor(
  transaction: DatabaseExecutor,
  eventId: string,
  nowIso: string,
): Promise<void> {
  await deleteOperationalHistoryInExecutor(transaction, 'balance_entries', [eventId], nowIso);
}
