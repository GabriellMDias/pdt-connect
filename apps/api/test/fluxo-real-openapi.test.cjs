const assert = require('node:assert/strict');
const { test } = require('node:test');
const { fluxoRealOpenApi } = require('../scripts/fluxo-real-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Fluxo Real exposes the protected, cents-based contract without database access', async () => {
  const spec = await withoutConnections(fluxoRealOpenApi);
  const operation = spec.paths['/api/financeiro/fluxo-real'].get;
  assert.deepEqual(operation.security, [{ bearer: [] }]);
  assert.match(operation.description, /fluxo-real:consultar/);
  assert.deepEqual(operation.parameters.map(p => p.name).sort(), ['finalDate', 'initialDate', 'storeIds']);
  assert.ok(operation.parameters.every(p => p.in === 'query' && p.required));
  assert.deepEqual(Object.keys(operation.responses), ['200','400','401','403','500']);
  const { FlowTotals, DailyFlow, Receipt, Payment, OpeningAccount, FluxoRealResponse } = spec.components.schemas;
  assert.deepEqual(FluxoRealResponse.required.slice().sort(), [
    'accounts', 'daily', 'filters', 'payments', 'queriedAt', 'receipts', 'stores', 'totals', 'warnings',
  ]);
  assert.equal(FlowTotals.properties.closing.nullable, true);
  assert.equal(OpeningAccount.properties.balance.nullable, true);
  for (const field of [
    Receipt.properties.vrAmount, Receipt.properties.viaCash, Receipt.properties.offset,
    Receipt.properties.fees, Receipt.properties.net, Payment.properties.deductions, DailyFlow.properties.paid,
  ]) {
    assert.equal(field.type, 'integer');
  }
});
