const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { mobileDeviceAdminOpenApi } = require('../scripts/mobile-device-admin-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Mobile administration exports seven deterministic contracts without starting providers or connections', async () => {
  const [first, second] = await withoutConnections(async () => [await mobileDeviceAdminOpenApi(), await mobileDeviceAdminOpenApi()]);
  assert.deepEqual(second, first);
  const operations = Object.values(first.paths).flatMap(Object.values);
  assert.equal(operations.length, 7);
  const ajv = new Ajv({ strict: false, allErrors: true }); addFormats(ajv);
  const compile = (schema) => ajv.compile({ ...schema, components: first.components });
  for (const operation of operations) {
    assert(operation.summary);
    assert(operation.security.some((s) => s.bearer));
    for (const status of ['200', '400', '401', '403']) assert(operation.responses[status]?.content?.['application/json']?.schema);
    assert(!operation.responses['201'], 'Existing administration POSTs use 200');
    for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
    if (operation.requestBody) compile(operation.requestBody.content['application/json'].schema);
  }
  const validate = compile({ $ref: '#/components/schemas/MobileDeviceDetailEntity' });
  assert.equal(validate({ id: 'invalid' }), false);
  const provisioner = compile(first.components.schemas.MobileDeviceDetailEntity.properties.provisionedBy);
  assert.equal(provisioner(null), true);
  assert.equal(provisioner({ id: 1, name: 'Synthetic provisioner' }), true);
  assert.equal(provisioner({ id: 'wrong', name: 'Invalid' }), false);
  assert.equal(provisioner({}), false);
  assert.equal(provisioner('invalid'), false);
  const administration = compile(first.components.schemas.MobileDeviceDetailEntity.properties.administration);
  assert.equal(administration({ canAdminister: true, canRevokeSessions: false }), true);
  assert.equal(administration({ canAdminister: 'true' }), false);
  const revoke = compile({ $ref: '#/components/schemas/RevokeMobileDeviceDto' });
  assert.equal(revoke({}), true, 'Legacy empty body remains supported');
  assert.equal(first.paths['/api/mobile/devices/{id}/revoke'].post.requestBody.required, false);
  const authorize = compile({ $ref: '#/components/schemas/AuthorizeMobileDeviceDto' });
  assert.equal(authorize({ reason: 'Reviewed', expectedStatus: 'BLOCKED' }), true);
  assert.equal(authorize({ reason: 'Reviewed', expectedStatus: 'ACTIVE' }), false);
});
