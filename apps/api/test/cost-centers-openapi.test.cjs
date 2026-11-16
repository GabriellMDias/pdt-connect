const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const { costCentersOpenApi } = require('../scripts/cost-centers-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('cost center CRUD exports its five operations with actual status codes and nullable legacy state', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await costCentersOpenApi(), await costCentersOpenApi()]);
  assert.deepEqual(spec, repeated);
  const operations = Object.values(spec.paths).flatMap(Object.values);
  assert.equal(operations.length, 5);
  const ajv = new Ajv({ strict: false, allErrors: true });
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const operation of operations) {
    assert.ok(operation.summary);
    assert.ok(operation.security.some(requirement => requirement.bearer));
    assert.ok(operation.responses['401']);
    for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
    if (operation.requestBody) compile(operation.requestBody.content['application/json'].schema);
  }
  const item = spec.paths['/api/cost-centers/{id}'];
  assert.ok(item.patch.responses['200']);
  assert.equal(item.patch.responses['201'], undefined);
  assert.ok(spec.paths['/api/cost-centers'].post.responses['201']);
  const validate = compile({ $ref: '#/components/schemas/CostCenterEntity' });
  assert.equal(validate({ id: 1, description: 'Synthetic center', activeStatus: null }), true);
  assert.equal(validate({ id: 1, description: 'Synthetic center', activeStatus: false }), true);
  assert.equal(validate({ id: 1, description: 'Synthetic center', activeStatus: 'false' }), false);
  assert.equal(validate({ id: 1.5, description: 'Synthetic center', activeStatus: true }), false);
  const update = compile(item.patch.requestBody.content['application/json'].schema);
  assert.equal(update({}), true);
  assert.equal(update({ activeStatus: null }), true);
  assert.equal(update({ activeStatus: 'true' }), false);
  assert.deepEqual(Object.keys(spec.components.schemas).sort(),
    ['CostCenterEntity', 'CostCenterErrorEntity', 'CreateCostCenterDto', 'UpdateCostCenterDto']);
});
