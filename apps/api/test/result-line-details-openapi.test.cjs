const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { resultLineDetailsOpenApi } = require('../scripts/result-line-details-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('result line details export both routes with distinct accounting and operational items', async () => {
  const [spec, repeated] = await withoutConnections(async () => [
    await resultLineDetailsOpenApi(), await resultLineDetailsOpenApi(),
  ]);
  assert.deepEqual(spec, repeated);
  const base = '/api/dre/result-lines';
  const literal = base + '/recBruta/details';
  const parameterized = base + '/{lineId}/details';
  assert.deepEqual(Object.keys(spec.paths).sort(), [literal, parameterized].sort());
  const ajv = new Ajv({ strict: false });
  addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const [path, methods] of Object.entries(spec.paths)) {
    assert.deepEqual(Object.keys(methods), ['get']);
    const { get } = methods;
    assert.ok(get.summary);
    assert.deepEqual(get.security, [{ bearer: [] }]);
    assert.deepEqual(get.parameters.filter(param => param.in === 'query').map(param => param.name).sort(),
      ['costCenterId', 'costCenterIds', 'finalDate', 'initialDate', 'storeId', 'storeIds']);
    assert.deepEqual(get.parameters.filter(param => param.required && param.in === 'query').map(param => param.name).sort(),
      ['finalDate', 'initialDate']);
    const pathParameters = get.parameters.filter(param => param.in === 'path');
    assert.deepEqual(pathParameters.map(param => param.name), path === parameterized ? ['lineId'] : []);
    assert.ok(pathParameters.every(param => param.required));
    for (const status of [200, 400, 401, 403, 500]) compile(get.responses[status].content['application/json'].schema);
  }
  const detail = compile(spec.components.schemas.ResultLineDetailsEntity.properties.items);
  const baseItem = {
    date: '2026-09-28', storeId: 1, costCenterId: 10, origin: 'PDT Connect',
    description: 'Synthetic', debitValue: 0, creditValue: 5, value: 5,
  };
  assert.equal(detail([{ ...baseItem, source: 'NOT_CONSOLIDATED' }]), true);
  assert.equal(detail([{ ...baseItem, source: 'CONSOLIDATED' }]), false);
  assert.equal(detail([{ ...baseItem, source: 'UNKNOWN' }]), false);
});
