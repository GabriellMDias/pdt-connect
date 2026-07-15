import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateOverallSyncProgress,
  completeSyncOperation,
  confirmSyncOperationProgress,
  createInitialSyncOperationProgress,
  markRunningSyncOperation,
  parseSyncOperationProgress,
  selectCurrentSyncOperation,
  startSyncOperation,
} from './sync-operation-progress';

test('progresso confirmado nunca diminui nem ultrapassa o total', () => {
  let progress = createInitialSyncOperationProgress('full');
  progress = startSyncOperation(progress, 'products', 22_540, '2026-01-01T00:00:00Z');
  progress = confirmSyncOperationProgress(progress, 'products', 500, 22_540);
  progress = confirmSyncOperationProgress(progress, 'products', 400, 22_540);
  progress = confirmSyncOperationProgress(progress, 'products', 30_000, 22_540);
  const products = progress.find((item) => item.operation === 'products');
  assert.equal(products?.processed, 22_540);
});

test('cancelamento preserva a quantidade confirmada', () => {
  let progress = createInitialSyncOperationProgress('full');
  progress = startSyncOperation(progress, 'products', 1_000);
  progress = confirmSyncOperationProgress(progress, 'products', 500, 1_000);
  progress = markRunningSyncOperation(progress, 'cancelled');
  const products = progress.find((item) => item.operation === 'products');
  assert.equal(products?.status, 'cancelled');
  assert.equal(products?.processed, 500);
});

test('progresso geral so existe quando todos os totais sao conhecidos', () => {
  let progress = createInitialSyncOperationProgress('full');
  assert.equal(calculateOverallSyncProgress(progress), null);
  progress = progress.map((operation) => ({
    ...operation,
    processed: 4,
    total: 10,
  }));
  assert.equal(calculateOverallSyncProgress(progress)?.percentage, 40);
  progress = progress.map((operation) => ({
    ...operation,
    processed: 10,
  }));
  assert.equal(calculateOverallSyncProgress(progress)?.percentage, 100);
});

test('retomada preserva o progresso confirmado persistido', () => {
  let progress = createInitialSyncOperationProgress('full');
  progress = startSyncOperation(progress, 'products', 22_540);
  progress = confirmSyncOperationProgress(progress, 'products', 1_500, 22_540);

  const restored = parseSyncOperationProgress(JSON.stringify(progress), 'full');
  const products = restored.find((item) => item.operation === 'products');

  assert.equal(products?.status, 'running');
  assert.equal(products?.processed, 1_500);
  assert.equal(products?.total, 22_540);
});

test('operacao sem total informa apenas a quantidade confirmada', () => {
  let progress = createInitialSyncOperationProgress('full');
  progress = startSyncOperation(progress, 'products');
  progress = confirmSyncOperationProgress(progress, 'products', 157);

  const operation = progress.find((item) => item.operation === 'products');
  assert.equal(operation?.processed, 157);
  assert.equal(operation?.total, null);
  assert.equal(calculateOverallSyncProgress(progress), null);
});

test('conclusao corrige progresso legado acima do total', () => {
  let progress = createInitialSyncOperationProgress('full').map((operation) =>
    operation.operation === 'products'
      ? { ...operation, status: 'running' as const, processed: 20, total: 10 }
      : operation,
  );
  progress = completeSyncOperation(progress, 'products', 10);

  assert.equal(
    progress.find((item) => item.operation === 'products')?.processed,
    10,
  );
});

test('remove progresso legado de envio ao restaurar uma sincronizacao', () => {
  const restored = parseSyncOperationProgress(
    JSON.stringify([
      {
        operation: 'push_outbox',
        label: 'Enviando registros pendentes',
        status: 'running',
        processed: 3,
        total: 10,
      },
      {
        operation: 'products',
        label: 'Produtos',
        status: 'pending',
        processed: 0,
        total: null,
      },
    ]),
    'full',
  );

  assert.equal(restored.some((item) => item.operation === 'push_outbox'), false);
  assert.equal(restored.some((item) => item.operation === 'products'), true);
});

test('job legado do tipo push termina sem operacoes de sincronizacao', () => {
  assert.deepEqual(createInitialSyncOperationProgress('push'), []);
});

test('modal seleciona somente a operacao que esta em execucao', () => {
  let progress = createInitialSyncOperationProgress('full');
  progress = startSyncOperation(progress, 'users', 84);
  progress = confirmSyncOperationProgress(progress, 'users', 20, 84);

  const current = selectCurrentSyncOperation(progress, 'users');

  assert.equal(current?.operation, 'users');
  assert.equal(current?.processed, 20);
  assert.equal(current?.total, 84);
});

test('modal avanca para a proxima operacao sem manter a concluida visivel', () => {
  let progress = createInitialSyncOperationProgress('full');
  progress = startSyncOperation(progress, 'users', 84);
  progress = completeSyncOperation(progress, 'users', 84);
  progress = startSyncOperation(progress, 'products', 22_540);

  assert.equal(
    selectCurrentSyncOperation(progress, 'products')?.operation,
    'products',
  );
});
