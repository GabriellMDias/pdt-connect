const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { displayProductListingCatalogOpenApi } = require('../scripts/display-product-listing-catalog-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Display product listing catalog exports twelve operations with local, ERP and image response shapes', async () => {
  const [spec, repeated] = await withoutConnections(async () => [
    await displayProductListingCatalogOpenApi(), await displayProductListingCatalogOpenApi(),
  ]);
  assert.deepEqual(spec, repeated);
  const root = '/api/display-product-listings';
  const expected = {
    [root]: { get: 200, post: 201 },
    [root + '/products/search']: { get: 200 },
    [root + '/merchandising']: { get: 200 },
    [root + '/{id}']: { get: 200, patch: 200, delete: 200 },
    [root + '/{id}/products']: { post: 201, delete: 200 },
    [root + '/{id}/products/select-filtered']: { post: 201 },
    [root + '/{id}/products/{productId}']: { patch: 200 },
    [root + '/{id}/products/{productId}/image']: { get: 200 },
  };
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(expected).sort());
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const [route, methods] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(spec.paths[route]).sort(), Object.keys(methods).sort());
    for (const [method, success] of Object.entries(methods)) {
      const operation = spec.paths[route][method];
      assert.ok(operation.summary);
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      assert.ok(operation.responses[success]);
      for (const response of Object.values(operation.responses)) {
        for (const media of Object.values(response.content ?? {})) compile(media.schema);
      }
      for (const media of Object.values(operation.requestBody?.content ?? {})) compile(media.schema);
    }
  }
  const preview = spec.paths[root + '/{id}/products/{productId}/image'].get.responses;
  assert.equal(preview['200'].content['image/png'].schema.format, 'binary');
  assert.ok(preview['206'].headers['Content-Range']);
  assert.equal(preview['304'].content, undefined);
  const { schemas } = spec.components;
  const item = compile(schemas.ProductListingDetailEntity.properties.products.items);
  const unavailable = { idProduto: 101, selected: true, highlight: false, availableForStore: false };
  assert.equal(item(unavailable), true);
  assert.equal(item({ ...unavailable, availableForStore: true }), false);
});
