import assert from 'node:assert/strict';
import test from 'node:test';
import type { LocalMasterStore } from '@/src/features/bootstrap/types';
import {
  reconcileCurrentStoreId,
  resolveCurrentStore,
} from './store-reconciliation';

function store(id: number, activeStatus = true): LocalMasterStore {
  return {
    id,
    description: `Loja ${id}`,
    storeName: `Loja ${id}`,
    cnpj: null,
    activeStatus,
    syncedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

test('mantem a loja persistida quando ela continua autorizada', () => {
  assert.equal(reconcileCurrentStoreId(2, [store(1), store(2)]), 2);
});

test('loja escolhida antes da sincronizacao tem prioridade sobre a persistida', () => {
  const stores = [store(1), store(5)];
  const result = resolveCurrentStore({
    preferredStoreId: 5,
    persistedStoreId: 1,
    availableStores: stores,
  });

  assert.equal(result.currentStoreId, 5);
  assert.equal(result.currentStore, stores[1]);
  assert.equal(result.source, 'preferred_before_sync');
  assert.equal(result.preferredStoreRejected, false);
});

test('nao usa a primeira loja como fallback enquanto a preferida continua valida', () => {
  assert.equal(reconcileCurrentStoreId(1, [store(1), store(5)], 5), 5);
});

test('seleciona a primeira loja autorizada quando a anterior perde acesso', () => {
  assert.equal(reconcileCurrentStoreId(3, [store(1), store(2)]), 1);
});

test('nao seleciona loja inativa ou fora das permissoes carregadas', () => {
  assert.equal(reconcileCurrentStoreId(2, [store(2, false)]), null);
});

test('mantem a preferencia persistida quando a preferida da sincronizacao perdeu acesso', () => {
  const result = resolveCurrentStore({
    preferredStoreId: 5,
    persistedStoreId: 1,
    availableStores: [store(1)],
  });

  assert.equal(result.currentStoreId, 1);
  assert.equal(result.source, 'persisted_for_user');
  assert.equal(result.preferredStoreRejected, true);
});

test('cada usuario pode reconciliar sua preferencia sem compartilhar estado', () => {
  const stores = [store(1), store(5)];
  const userA = resolveCurrentStore({
    persistedStoreId: 5,
    availableStores: stores,
  });
  const userB = resolveCurrentStore({
    persistedStoreId: 1,
    availableStores: stores,
  });

  assert.equal(userA.currentStoreId, 5);
  assert.equal(userB.currentStoreId, 1);
  assert.notEqual(userA.currentStore, userB.currentStore);
});

test('recarregamento cria uma nova referencia da loja para consumidores reativos', () => {
  const before = resolveCurrentStore({
    persistedStoreId: 5,
    availableStores: [store(1), store(5)],
  });
  const after = resolveCurrentStore({
    preferredStoreId: 5,
    persistedStoreId: 1,
    availableStores: [store(1), store(5)],
  });

  assert.equal(before.currentStoreId, 5);
  assert.equal(after.currentStoreId, 5);
  assert.notEqual(before.currentStore, after.currentStore);
});
