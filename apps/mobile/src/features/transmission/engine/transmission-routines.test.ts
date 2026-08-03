import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveTransmissionRoutine } from './transmission-routines';

test('mapeia todas as rotinas reais da outbox pela mesma fonte', () => {
  assert.deepEqual(resolveTransmissionRoutine('balance.item.recorded'), {
    code: 'balance',
    label: 'Balanço',
    eventTypePrefix: 'balance.',
  });
  assert.equal(resolveTransmissionRoutine('rupture.')?.code, 'rupture');
  assert.equal(resolveTransmissionRoutine('exchange.item.recorded')?.code, 'exchange');
  assert.equal(resolveTransmissionRoutine('consumption.item.recorded')?.code, 'consumption');
  assert.equal(resolveTransmissionRoutine('production.item.recorded')?.code, 'production');
  assert.equal(resolveTransmissionRoutine('unknown.item.recorded'), null);
});
