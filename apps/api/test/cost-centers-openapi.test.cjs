const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const { costCentersOpenApi } = require('../scripts/cost-centers-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('cost center and allocation contracts export ten operations with actual status codes and nullable legacy state', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await costCentersOpenApi(), await costCentersOpenApi()]);
  assert.deepEqual(spec, repeated);
  const operations = Object.values(spec.paths).flatMap(Object.values);
  assert.equal(operations.length, 10);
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
    ['CostCenterEntity', 'CostCenterErrorEntity', 'CostCenterTypeEntity', 'CostCenterTypeItemDto',
      'CostCenterTypeItemEntity', 'CostCenterTypeRecordEntity', 'CreateCostCenterDto', 'CreateCostCenterTypeDto',
      'UpdateCostCenterDto', 'UpdateCostCenterTypeDto'].sort());
  const allocation = '/api/cost-centers/update-cost-center-type/{id}';
  assert.ok(spec.paths[allocation].patch.responses['200']);
  assert.equal(spec.paths[allocation].patch.responses['201'], undefined);
  assert.ok(spec.paths[allocation].patch.responses['403']);
  const record = { id: 1, description: 'Synthetic allocation', id_costcentertype_vr: 100,
    codcencus_sankhya: null, activeStatus: null, verified: false, useParticipationStore: false, useParticipationCostCenter: false };
  assert.equal(compile({ $ref: '#/components/schemas/CostCenterTypeRecordEntity' })(record), true);
  const listing = compile({ $ref: '#/components/schemas/CostCenterTypeEntity' });
  assert.equal(listing(record), false);
  assert.equal(listing({ ...record, costCenterTypeItems: [{ id: 2, costCenterTypeId: 1,
    costCenterId: null, storeId: null, percentage: null, participation: null }] }), true);
  const create = compile(spec.paths['/api/cost-centers/create-cost-center-type'].post.requestBody.content['application/json'].schema);
  const body = { description: 'Synthetic allocation', verified: false, useParticipationStore: false,
    useParticipationCostCenter: false, costCenterTypeItems: [{ costCenterId: 1, storeId: 1, percentage: 100 }] };
  assert.equal(create(body), true);
  assert.equal(create({ ...body, costCenterTypeItems: [{ costCenterId: 1, storeId: 1, participation: false }] }), true);
  assert.equal(create({ ...body, costCenterTypeItems: [] }), false);
  const patch = compile(spec.paths[allocation].patch.requestBody.content['application/json'].schema);
  assert.equal(patch({ costCenterTypeItems: null }), true);
  assert.equal(patch({ costCenterTypeItems: [] }), false);
  assert.match(spec.paths['/api/cost-centers/find-one-cost-center-type/{id}'].get.responses['200'].description, /vazio/);
});
