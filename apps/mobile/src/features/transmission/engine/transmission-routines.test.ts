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
  assert.equal(resolveTransmissionRoutine('breakage.item.recorded')?.code, 'breakage');
  assert.equal(resolveTransmissionRoutine('loss.item.recorded')?.code, 'loss');
  assert.equal(resolveTransmissionRoutine('production.item.recorded')?.code, 'production');
  assert.deepEqual(resolveTransmissionRoutine('outgoing_invoice.conference.submitted'), {
    code: 'outgoing_invoice',
    label: 'Conferência de NF Saída',
    eventTypePrefix: 'outgoing_invoice.',
  });
  assert.deepEqual(resolveTransmissionRoutine('incoming_invoice.conference.submitted'), {
    code: 'incoming_invoice',
    label: 'Conferência de NF Entrada',
    eventTypePrefix: 'incoming_invoice.',
  });
  assert.equal(resolveTransmissionRoutine('unknown.item.recorded'), null);
});
