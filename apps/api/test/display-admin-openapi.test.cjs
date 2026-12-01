const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { displayAdminOpenApi } = require('../scripts/display-admin-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Display administration exports all eight operations with no database or socket', async () => {
  const [first, second] = await withoutConnections(async () => [await displayAdminOpenApi(), await displayAdminOpenApi()]);
  assert.deepEqual(first, second);
  const expected = {
    '/api/displays': { get: ['consultar', 200], post: ['editar', 201, 400] },
    '/api/displays/{id}': { get: ['consultar', 200, 400, 404], patch: ['editar', 200, 400, 404, 409], delete: ['editar', 200, 400, 404, 500] },
    '/api/displays/{id}/unlink': { post: ['editar', 200, 400, 404, 409] },
    '/api/displays/{id}/link': { post: ['vincular', 200, 400, 404, 409, 410] },
    '/api/displays/pairing/lookup': { post: ['vincular', 200, 400, 404, 409, 410] },
  };
  assert.deepEqual(Object.keys(first.paths).sort(), Object.keys(expected).sort());
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: first.components });
  for (const [route, methods] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(first.paths[route]).sort(), Object.keys(methods).sort());
    for (const [method, [permission, ...statuses]] of Object.entries(methods)) {
      const operation = first.paths[route][method];
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      assert.match(operation.description, new RegExp(`displays:${permission}\\b`));
      assert.deepEqual(Object.keys(operation.responses), [...statuses, 401, 403].sort().map(String));
      if (route.includes('{id}')) {
        const id = operation.parameters.find(param => param.name === 'id');
        assert.equal(id.required, true);
        assert.equal(id.schema.format, 'uuid');
      }
      for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
      if (['post', 'patch'].includes(method)) compile(operation.requestBody.content['application/json'].schema);
    }
  }
  const detail = first.paths['/api/displays/{id}'].get;
  const detailSchema = detail.responses['200'].content['application/json'].schema;
  const storage = detailSchema.properties.diagnostics.properties.storage;
  assert.equal(storage.properties.totalBytes.type, 'string');
  assert.equal(storage.properties.totalBytes.nullable, true);
  assert.equal(detailSchema.properties.device.additionalProperties, false);
  const { LinkDisplayDto, LookupDisplayPairingDto, UpdateDisplayConfigurationDto } = first.components.schemas;
  assert.deepEqual(LinkDisplayDto, LookupDisplayPairingDto);
  assert.deepEqual(LinkDisplayDto.required, ['code']);
  assert.deepEqual(UpdateDisplayConfigurationDto.required.sort(), ['expectedConfigurationRevision', 'listTransitionSeconds', 'name',
    'promoTransitionSeconds', 'promotionalOnly', 'showLogo', 'showNews', 'theme', 'verticalLayout']);
  assert.equal(UpdateDisplayConfigurationDto.properties.storeId.type, 'integer');
  assert.equal(UpdateDisplayConfigurationDto.properties.storeId.nullable, true);
  assert.equal(UpdateDisplayConfigurationDto.properties.expectedConfigurationRevision.type, 'integer');
});
