const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { displayPairingOpenApi } = require('../scripts/display-pairing-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Display device contracts export without connections and distinguish pending from linked delivery', async () => {
  const [first, second] = await withoutConnections(async () => [await displayPairingOpenApi(), await displayPairingOpenApi()]);
  assert.deepEqual(first, second);
  assert.equal(Object.keys(first.paths).length, 3);
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const compile = (schema) => ajv.compile({ ...schema, components: first.components });
  for (const operation of Object.values(first.paths).flatMap(Object.values)) {
    assert.ok(operation.summary);
    for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
    if (operation.requestBody) compile(operation.requestBody.content['application/json'].schema);
  }
  const initiation = first.paths['/api/displays/pairing-requests'].post;
  assert.ok(initiation.responses['201']);
  assert.ok(!initiation.security?.length);
  const status = first.paths['/api/displays/pairing-status'].get;
  assert.ok(status.parameters.some((parameter) => parameter.in === 'header' && parameter.name === 'X-Display-Pairing-Token' && parameter.required));
  const heartbeat = first.paths['/api/displays/heartbeat'].post;
  assert.ok(heartbeat.responses['200']);
  assert.ok(!heartbeat.responses['201']);
  assert.ok(heartbeat.security.some((security) => security.bearer));

  const validateHeartbeat = compile(heartbeat.requestBody.content['application/json'].schema);
  assert.equal(validateHeartbeat({}), true);
  assert.equal(validateHeartbeat({ application: { version: '2.8.0' }, storage: { totalBytes: 0 } }), true);
  assert.equal(validateHeartbeat({ storage: { totalBytes: -1 } }), false);
  assert.equal(validateHeartbeat({ player: {} }), false);
  assert.equal(validateHeartbeat({ player: { state: 'UNKNOWN_STATE' } }), false);
  assert.equal(validateHeartbeat({ player: { state: 'PLAYING', current: null } }), true);
  assert.equal(validateHeartbeat({ screen: { orientation: null }, application: { version: null },
    storage: { totalBytes: null }, lastError: null, player: null, weather: null, updater: null }), true);
  assert.equal(validateHeartbeat({ lastError: { code: 'synthetic' } }), false);
  assert.equal(validateHeartbeat({ content: { products: { configuredRevision: 'A'.repeat(64),
    storedListingCount: 0, productCount: 0, imageCount: 0, imageBytes: 0, pendingImageDownloads: 0, pendingImageBytes: 0 } } }), true);

  const validate = compile(status.responses['200'].content['application/json'].schema);
  const pending = { deviceId: '40000000-0000-4000-8000-000000000001',
    displayId: '40000000-0000-4000-8000-000000000001', deviceIdentifier: '40000000-0000-4000-8000-000000000002',
    status: 'PENDING', linked: false, expiresAt: null, serverTime: '2026-11-13T12:00:00.000Z' };
  assert.equal(validate(pending), true);
  assert.equal(validate({ ...pending, status: 'EXPIRED' }), true);
  assert.equal(validate({ ...pending, linked: true }), false);
  const linked = { ...pending, displayId: '40000000-0000-4000-8000-000000000003', status: 'LINKED',
    linked: true, name: 'Synthetic TV', linkedAt: null, deviceToken: 'synthetic-credential' };
  delete linked.expiresAt;
  assert.equal(validate(linked), true);
  assert.equal(validate({ ...linked, linked: false }), false);
  delete linked.deviceToken;
  assert.equal(validate(linked), false);
});
