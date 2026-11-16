const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { displayAdminOpenApi } = require('../scripts/display-admin-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Display administration exports only the two read operations with no database or socket', async () => {
  const [first, second] = await withoutConnections(async () => [await displayAdminOpenApi(), await displayAdminOpenApi()]);
  assert.deepEqual(first, second);
  assert.deepEqual(Object.keys(first.paths), ['/api/displays', '/api/displays/{id}']);
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  for (const path of Object.values(first.paths)) {
    assert.deepEqual(Object.keys(path), ['get']);
    assert.deepEqual(path.get.security, [{ bearer: [] }]);
    assert.match(path.get.description, /displays:consultar/);
    for (const response of Object.values(path.get.responses)) {
      ajv.compile({ ...response.content['application/json'].schema, components: first.components });
    }
  }
  const listing = first.paths['/api/displays'].get;
  assert.deepEqual(Object.keys(listing.responses), ['200', '401', '403']);
  const detail = first.paths['/api/displays/{id}'].get;
  assert.deepEqual(Object.keys(detail.responses), ['200', '400', '401', '403', '404']);
  assert.equal(detail.parameters.find(param => param.name === 'id').schema.format, 'uuid');
  const detailSchema = detail.responses['200'].content['application/json'].schema;
  const storage = detailSchema.properties.diagnostics.properties.storage;
  assert.equal(storage.properties.totalBytes.type, 'string');
  assert.equal(storage.properties.totalBytes.nullable, true);
  assert.equal(detailSchema.properties.device.additionalProperties, false);
});
