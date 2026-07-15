import assert from 'node:assert/strict';
import test from 'node:test';
import {
  notifyLocalAuthorizationChanged,
  subscribeToLocalAuthorizationChanges,
  type LocalAuthorizationChange,
} from './sync-domain-events';

test('propaga a loja do job para a reconciliacao reativa apos o commit', () => {
  let received: LocalAuthorizationChange | null = null;
  const unsubscribe = subscribeToLocalAuthorizationChanges((change) => {
    received = change;
  });

  notifyLocalAuthorizationChanged({
    userId: 10,
    preferredStoreId: 5,
    reason: 'device_bootstrap_committed',
  });
  unsubscribe();

  assert.deepEqual(received, {
    userId: 10,
    preferredStoreId: 5,
    reason: 'device_bootstrap_committed',
  });
});

test('unsubscribe impede que providers antigos recebam novas reconciliacoes', () => {
  let calls = 0;
  const unsubscribe = subscribeToLocalAuthorizationChanges(() => {
    calls += 1;
  });
  unsubscribe();

  notifyLocalAuthorizationChanged({
    userId: 10,
    preferredStoreId: 1,
    reason: 'sync_finalized',
  });

  assert.equal(calls, 0);
});
