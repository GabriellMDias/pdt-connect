import { runInTransaction } from '@/src/database/client';
import { getReadyDatabase } from '@/src/database/repositories/shared';
import {
  deleteOperationalHistoryInExecutor,
  operationalHistoryTables,
} from '@/src/database/repositories/operational-history-removal';

export type ClearDataRoutineKey = keyof typeof operationalHistoryTables;

type ClearDataRoutineSummary = {
  routine: ClearDataRoutineKey;
  deletedEntries: number;
  deletedOutboxEvents: number;
};

export async function clearOperationalDataByScope(payload: {
  userId: number;
  storeId: number;
  routines: readonly ClearDataRoutineKey[];
}): Promise<ClearDataRoutineSummary[]> {
  const db = await getReadyDatabase();
  return runInTransaction(db, async (transaction) => {
    const summaries: ClearDataRoutineSummary[] = [];
    for (const routine of payload.routines) {
      const table = operationalHistoryTables[routine];
      const rows = await transaction.getAllAsync<{ event_id: string }>(
        `SELECT event_id FROM ${table} WHERE user_id = ? AND store_id = ?`,
        [payload.userId, payload.storeId],
      );
      const removed = await deleteOperationalHistoryInExecutor(
        transaction, table, rows.map((row) => row.event_id),
      );
      summaries.push({ routine, ...removed });
    }
    return summaries;
  });
}
