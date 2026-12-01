const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const { costCenterComparativeOpenApi } = require('../scripts/cost-center-comparative-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('the comparative exports its real query, permission and numeric response without connections', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await costCenterComparativeOpenApi(), await costCenterComparativeOpenApi()]);
  assert.deepEqual(spec, repeated);
  const route = '/api/cost-center-comparative';
  assert.deepEqual(Object.keys(spec.paths), [route]);
  assert.deepEqual(Object.keys(spec.paths[route]), ['get']);
  const operation = spec.paths[route].get;
  assert.deepEqual(operation.security, [{ bearer: [] }]);
  assert.match(operation.description, /cost-center-comparative:consultar/);
  assert.deepEqual(Object.keys(operation.responses), ['200', '400', '401', '403', '500']);
  assert.deepEqual(operation.parameters.map(parameter => parameter.name).sort(), ['finalDate', 'initialDate', 'mode', 'storeId']);
  assert.ok(operation.parameters.every(parameter => parameter.in === 'query' && parameter.required));
  const store = operation.parameters.find(parameter => parameter.name === 'storeId');
  assert.equal(store.schema.type, 'array');
  assert.equal(store.style, 'form');
  assert.equal(store.explode, true);
  assert.deepEqual(spec.components.schemas.CompareMode.enum, ['range', 'month']);
  const ajv = new Ajv({ strict: false, allErrors: true });
  for (const response of Object.values(operation.responses)) {
    ajv.compile({ ...response.content['application/json'].schema, components: spec.components });
  }
  const validate = ajv.compile({ ...operation.responses['200'].content['application/json'].schema, components: spec.components });
  const row = { costCenterId: 3, departmentVrId1: 2, departmentVrDesc: 'Synthetic department',
    saleValue: 150, saleValuePastPeriodData: 100, percMA: 50, saleValuePastYearPeriodData: 0,
    percAA: 0, partLastYear: 0, part: 100, tendencia: 150 };
  assert.equal(validate([row]), true);
  assert.equal(validate([]), true);
  assert.equal(validate([{ ...row, saleValue: '150' }]), false);
  assert.equal(validate([{ ...row, costCenterId: 3.5 }]), false);
  const incomplete = { ...row };
  delete incomplete.tendencia;
  assert.equal(validate([incomplete]), false);
});
