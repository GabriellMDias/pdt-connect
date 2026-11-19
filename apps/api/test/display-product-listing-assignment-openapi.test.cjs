const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { displayProductListingAssignmentOpenApi } = require('../scripts/display-product-listing-assignment-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Display product listing assignments export six operations and separate linked and available shapes', async () => {
  const [spec, repeated] = await withoutConnections(async () => [
    await displayProductListingAssignmentOpenApi(), await displayProductListingAssignmentOpenApi(),
  ]);
  assert.deepEqual(spec, repeated);
  const root = '/api/displays/{displayId}/product-listings';
  const expected = {
    [root]: { get: 200, post: 201 },
    [root + '/available']: { get: 200 },
    [root + '/order']: { patch: 200 },
    [root + '/{assignmentId}/active']: { patch: 200 },
    [root + '/{assignmentId}']: { delete: 200 },
  };
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(expected).sort());
  const ajv = new Ajv({ strict: false });
  addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const [route, methods] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(spec.paths[route]).sort(), Object.keys(methods).sort());
    for (const [method, success] of Object.entries(methods)) {
      const operation = spec.paths[route][method];
      assert.ok(operation.summary);
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      assert.ok(operation.responses[success]);
      const pathParameters = operation.parameters.filter(param => param.in === 'path');
      assert.deepEqual(pathParameters.map(param => param.name).sort(),
        route.includes('{assignmentId}') ? ['assignmentId', 'displayId'] : ['displayId']);
      assert.ok(pathParameters.every(param => param.required && param.schema.format === 'uuid'));
      for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
      if (operation.requestBody) compile(operation.requestBody.content['application/json'].schema);
    }
  }
  const { schemas } = spec.components;
  assert.equal(schemas.DisplayProductListingsEntity.properties.displayStoreId.nullable, true);
  assert.deepEqual(Object.keys(schemas.DisplayProductListingStoreEntity.properties).sort(),
    ['activeStatus', 'description', 'id', 'storeName']);
  assert.ok(schemas.DisplayAssignedProductListingEntity.required.includes('highlightCount'));
  assert.equal(schemas.DisplayAvailableProductListingEntity.properties.highlightCount, undefined);
  assert.equal(schemas.DisplayAvailableProductListingsEntity.properties.pageSize.maximum, 50);
});
