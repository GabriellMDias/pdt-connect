const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { mobileDeviceCredentialOpenApi } = require('../scripts/mobile-device-credential-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Mobile credential contracts preserve public routes and existing response codes without connections', async () => {
  const [first, second] = await withoutConnections(async () => [
    await mobileDeviceCredentialOpenApi(), await mobileDeviceCredentialOpenApi(),
  ]);
  assert.deepEqual(second, first);
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const compile = (schema) => ajv.compile({ ...schema, components: first.components });
  assert.equal(Object.keys(first.paths).length, 5);
  for (const path of ['/register', '/token']) {
    const operation = first.paths['/api/mobile/devices'+path].post;
    assert.ok(!operation.security?.length);
    assert.ok(operation.responses['201']);
    assert.ok(!operation.responses['200']);
  }
  for (const path of ['/provision-options', '/provision', '/me']) {
    const operation = Object.values(first.paths['/api/mobile/devices'+path])[0];
    assert.ok(operation.security.some((security) => security.bearer));
  }
  for (const operation of Object.values(first.paths).flatMap(Object.values)) {
    assert.ok(operation.summary);
    for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
    if (operation.requestBody) compile(operation.requestBody.content['application/json'].schema);
  }
  const metadata = compile(first.components.schemas.MobileDeviceMetadataEntity);
  assert.equal(metadata({ name: 'Fixture', updatedAt: '2026-11-13T12:00:00.000Z', changed: false }), true);
  assert.equal(metadata({ name: 'Fixture', updatedAt: 'invalid', changed: false }), false);
  assert.equal(metadata({ name: 'Fixture', updatedAt: '2026-11-13T12:00:00.000Z', changed: 'false' }), false);
  const token = compile(first.components.schemas.RotatedMobileDeviceTokenEntity);
  assert.equal(token({}), false);
});
