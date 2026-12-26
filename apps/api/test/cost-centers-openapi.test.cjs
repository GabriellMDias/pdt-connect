const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const { costCentersOpenApi } = require('../scripts/cost-centers-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('cost centers export all thirteen operations including the actual ERP import contracts', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await costCentersOpenApi(), await costCentersOpenApi()]);
  assert.deepEqual(spec, repeated);
  const publicImport = '/api/cost-centers/get-cost-center-vr';
  const operations = Object.entries(spec.paths).flatMap(([route, methods]) =>
    Object.values(methods).map(operation => ({ route, operation })));
  assert.equal(operations.length, 13);
  const ajv = new Ajv({ strict: false, allErrors: true });
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const { route, operation } of operations) {
    assert.ok(operation.summary);
    if (route === publicImport) {
      assert.equal(operation.security, undefined);
      assert.equal(operation.responses['401'], undefined);
    } else {
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      assert.ok(operation.responses['401']);
    }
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
    ['CostCenterEntity', 'CostCenterErrorEntity', 'CostCenterSnkEntity', 'CostCenterTypeEntity', 'CostCenterTypeItemDto',
      'CostCenterTypeItemEntity', 'CostCenterTypeRecordEntity', 'CreateCostCenterDto', 'CreateCostCenterTypeDto',
      'CostCenterTypeVrGroupedEntity', 'CostCenterTypeVrItemEntity', 'CostCenterVrEntity',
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
  const post = spec.paths['/api/cost-centers/create-cost-center-type'].post;
  const header = post.parameters.find(parameter => parameter.in === 'header' && parameter.name === 'Idempotency-Key');
  assert.equal(header.required, false);
  assert.equal(header.schema.format, 'uuid');
  assert.match(post.description, /aviso pendente/);
  assert.match(post.responses['500'].description, /mesma chave/);
  assert.equal('pendingNotification' in spec.components.schemas.CostCenterTypeRecordEntity.properties, false);
  assert.ok(!spec.paths[allocation].patch.parameters.some(parameter => parameter.name === 'Idempotency-Key'));
  const create = compile(post.requestBody.content['application/json'].schema);
  for (const operation of [post, spec.paths[allocation].patch]) {
    assert.match(operation.responses['409'].description, /nível 3/);
  }
  const body = { description: 'Synthetic allocation', verified: false, useParticipationStore: false,
    useParticipationCostCenter: false, costCenterTypeItems: [{ costCenterId: 1, storeId: 1, percentage: 100 }] };
  assert.equal(create(body), true);
  assert.equal(create({ ...body, costCenterTypeItems: [{ costCenterId: 1, storeId: 1, participation: false }] }), true);
  assert.equal(create({ ...body, costCenterTypeItems: [] }), false);
  const patch = compile(spec.paths[allocation].patch.requestBody.content['application/json'].schema);
  for (const field of ['costCenterId', 'storeId']) {
    for (const value of [false, 0, 1.5, 2147483648]) {
      const costCenterTypeItems = [{ ...body.costCenterTypeItems[0], [field]: value }];
      assert.equal(create({ ...body, costCenterTypeItems }), false);
      assert.equal(patch({ costCenterTypeItems }), false);
    }
  }
  const link = spec.components.schemas.UpdateCostCenterTypeDto.properties;
  assert.equal(link.expectedVrTypeId.type, 'integer');
  assert.equal(link.id_costcentertype_vr.type, 'integer');
  assert.equal(patch({ expectedVrTypeId: 51, id_costcentertype_vr: 52 }), true);
  for (const field of ['expectedVrTypeId', 'id_costcentertype_vr']) {
    assert.equal(patch({ [field]: null }), false);
    assert.equal(patch({ [field]: 51.5 }), false);
  }
  assert.equal(patch({ id_costcentertype_vr: 0 }), false);
  assert.equal('expectedVrTypeId' in spec.components.schemas.CreateCostCenterTypeDto.properties, false);
  assert.match(spec.paths[allocation].patch.responses['409'].description, /vínculo/i);
  assert.equal(patch({ costCenterTypeItems: null }), true);
  assert.equal(patch({ costCenterTypeItems: [] }), false);
  assert.match(spec.paths['/api/cost-centers/find-one-cost-center-type/{id}'].get.responses['200'].description, /vazio/);
  const imports = {
    'get-cost-center-vr': ['201', '500'],
    'get-cost-center-type-vr': ['201', '401', '403', '500'],
    'get-cost-center-snk': ['201', '400', '401', '403', '404', '409', '500'],
  };
  for (const [suffix, statuses] of Object.entries(imports)) {
    const operation = spec.paths['/api/cost-centers/' + suffix].post;
    assert.deepEqual(Object.keys(operation.responses), statuses);
    assert.equal(operation.requestBody, undefined);
    if (suffix !== 'get-cost-center-vr') assert.match(operation.description, /cost-center-types:editar/);
  }
  const grouped = compile(spec.paths['/api/cost-centers/get-cost-center-type-vr'].post.responses['201'].content['application/json'].schema);
  const head = { id_costcentertype_vr: 90, description: 'Synthetic type', activeStatus: true };
  const importedItem = { costCenterId: 9101, storeId: null, percentage: null };
  assert.equal(grouped([{ ...head, items: [importedItem] }]), true);
  assert.equal(grouped([{ ...head, ...importedItem }]), false);
  assert.equal(grouped([{ ...head, items: [{ ...importedItem, percentage: '37.5' }] }]), false);
});
