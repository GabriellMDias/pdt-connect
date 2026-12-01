const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { dailyResultEditValuesOpenApi } = require('../scripts/daily-result-edit-values-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('manual result edits export GET and PUT with typed cell maps and receipts', async () => {
  const [spec, repeated] = await withoutConnections(async () => [
    await dailyResultEditValuesOpenApi(), await dailyResultEditValuesOpenApi(),
  ]);
  assert.deepEqual(spec, repeated);
  const path = '/api/dre/daily-result-edit-values';
  assert.deepEqual(Object.keys(spec.paths), [path]);
  const { get, put } = spec.paths[path];
  assert.deepEqual(Object.keys(spec.paths[path]).sort(), ['get', 'put']);
  const ajv = new Ajv({ strict: false });
  addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const [operation, model] of [[get, 'DailyResultEditableValuesEntity'], [put, 'DailyResultEditReceiptEntity']]) {
    assert.ok(operation.summary);
    assert.deepEqual(operation.security, [{ bearer: [] }]);
    assert.equal(operation.responses[200].content['application/json'].schema.$ref, '#/components/schemas/' + model);
    for (const status of [200, 400, 401, 403, 500]) compile(operation.responses[status].content['application/json'].schema);
  }
  assert.deepEqual(get.parameters.map(param => param.name).sort(), ['month', 'storeId']);
  assert.ok(get.parameters.every(param => param.required));
  const input = compile(put.requestBody.content['application/json'].schema);
  const body = { month: '2026-10', storeId: 1, changes: [{ costCenterId: 2, lineId: 'gross', value: 125.5 }] };
  assert.equal(input(body), true);
  assert.equal(input({ ...body, changes: [] }), false);
  const cells = compile(spec.components.schemas.DailyResultEditMatrixEntity.properties.cells);
  assert.equal(cells({ gross: { value: 0, editable: true, field: 'recBruta', readonlyReason: null } }), true);
  assert.equal(cells({ gross: { value: 0, editable: true } }), false);
});
