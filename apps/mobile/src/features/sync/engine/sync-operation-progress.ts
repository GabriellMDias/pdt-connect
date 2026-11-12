import type {
  SyncJobType,
  SyncOperationProgress,
} from '@/src/database/types';

const FULL_SYNC_OPERATIONS: readonly Pick<SyncOperationProgress, 'operation' | 'label'>[] = [
  { operation: 'users', label: 'Usuários' },
  { operation: 'stores', label: 'Lojas' },
  { operation: 'permissions', label: 'Permissões' },
  { operation: 'products', label: 'Produtos' },
  { operation: 'exchange_reasons', label: 'Motivos de troca' },
  { operation: 'consumption_reasons', label: 'Tipos de consumo' },
  { operation: 'breakage_reasons', label: 'Motivos de quebra' },
  { operation: 'loss_reasons', label: 'Motivos de perda' },
  { operation: 'production_recipes', label: 'Receitas de produção' },
  { operation: 'balance_headers', label: 'Balanços' },
];

export function createInitialSyncOperationProgress(
  jobType: SyncJobType,
): SyncOperationProgress[] {
  const definitions =
    jobType === 'push'
      ? []
      : FULL_SYNC_OPERATIONS;
  return definitions.map((item) => ({
    ...item,
    status: 'pending',
    processed: 0,
    total: null,
  }));
}

export function parseSyncOperationProgress(
  value: string | null | undefined,
  jobType: SyncJobType,
): SyncOperationProgress[] {
  const initial = createInitialSyncOperationProgress(jobType);
  try {
    const parsed = JSON.parse(value ?? '[]') as SyncOperationProgress[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return initial;
    }
    const allowedOperations = new Set(initial.map((item) => item.operation));
    const normalized = parsed
      .filter((item) => allowedOperations.has(item.operation))
      .map((item) => ({
        ...item,
        processed: Math.max(0, Number(item.processed) || 0),
        total: item.total == null ? null : Math.max(0, Number(item.total) || 0),
      }));
    return normalized.length > 0 || initial.length === 0 ? normalized : initial;
  } catch {
    return initial;
  }
}

function updateOperation(
  progress: readonly SyncOperationProgress[],
  operation: string,
  update: (current: SyncOperationProgress) => SyncOperationProgress,
): SyncOperationProgress[] {
  return progress.map((item) =>
    item.operation === operation ? update(item) : item,
  );
}

export function startSyncOperation(
  progress: readonly SyncOperationProgress[],
  operation: string,
  total: number | null = null,
  now = new Date().toISOString(),
): SyncOperationProgress[] {
  return updateOperation(progress, operation, (current) => ({
    ...current,
    status: 'running',
    total: total == null ? current.total : Math.max(0, total),
    startedAt: current.startedAt ?? now,
    completedAt: undefined,
    message: undefined,
  }));
}

export function confirmSyncOperationProgress(
  progress: readonly SyncOperationProgress[],
  operation: string,
  processed: number,
  total?: number | null,
  page?: { currentPage?: number; totalPages?: number },
): SyncOperationProgress[] {
  return updateOperation(progress, operation, (current) => {
    const nextTotal = total === undefined ? current.total : total;
    const confirmed = Math.max(current.processed, Math.max(0, processed));
    return {
      ...current,
      status: 'running',
      processed:
        nextTotal == null ? confirmed : Math.min(confirmed, Math.max(0, nextTotal)),
      total: nextTotal == null ? null : Math.max(0, nextTotal),
      ...page,
    };
  });
}

export function completeSyncOperation(
  progress: readonly SyncOperationProgress[],
  operation: string,
  total?: number | null,
  now = new Date().toISOString(),
): SyncOperationProgress[] {
  return updateOperation(progress, operation, (current) => {
    const nextTotal = total === undefined ? current.total : total;
    return {
      ...current,
      status: 'success',
      total: nextTotal == null ? null : Math.max(0, nextTotal),
      processed:
        nextTotal == null
          ? current.processed
          : Math.max(0, nextTotal),
      completedAt: now,
      message: undefined,
    };
  });
}

export function markRunningSyncOperation(
  progress: readonly SyncOperationProgress[],
  status: 'failed' | 'cancelled',
  message?: string,
  now = new Date().toISOString(),
): SyncOperationProgress[] {
  const targetOperation =
    progress.find((item) => item.status === 'running')?.operation ??
    progress.find((item) => item.status === 'pending')?.operation ??
    null;
  return progress.map((item) => {
    if (!targetOperation || item.operation !== targetOperation) return item;
    return { ...item, status, message, completedAt: now };
  });
}

export function selectCurrentSyncOperation(
  progress: readonly SyncOperationProgress[],
  preferredOperation?: string | null,
): SyncOperationProgress | null {
  const preferred = preferredOperation
    ? progress.find(
        (item) =>
          item.operation === preferredOperation &&
          item.status !== 'success',
      )
    : null;
  if (preferred) return preferred;

  return (
    progress.find((item) => item.status === 'running') ??
    progress.find((item) => item.status === 'failed') ??
    progress.find((item) => item.status === 'cancelled') ??
    progress.find((item) => item.status === 'pending') ??
    [...progress].reverse().find((item) => item.status === 'success') ??
    null
  );
}

export function calculateOverallSyncProgress(
  progress: readonly SyncOperationProgress[],
): { processed: number; total: number; percentage: number } | null {
  if (progress.length === 0 || progress.some((item) => item.total == null)) return null;
  const total = progress.reduce((sum, item) => sum + (item.total ?? 0), 0);
  if (total <= 0) return null;
  const processed = progress.reduce(
    (sum, item) => sum + Math.min(item.processed, item.total ?? item.processed),
    0,
  );
  return { processed, total, percentage: Math.round((processed / total) * 100) };
}
