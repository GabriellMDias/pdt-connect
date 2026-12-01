const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { notificationsOpenApi } = require('../scripts/notifications-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('notifications export JSON shapes and a text/event-stream success without connections', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await notificationsOpenApi(), await notificationsOpenApi()]);
  assert.deepEqual(spec, repeated);
  const expected = {
    '/api/notifications': { post: [201, 400, 401, 409, 500] },
    '/api/notifications/me': { get: [200, 401, 500] },
    '/api/notifications/stream': { get: [200, 401, 500] },
    '/api/notifications/{notificationId}/read': { patch: [200, 400, 401, 404, 500] },
    '/api/notifications/me/read-all': { patch: [200, 401, 500] },
    '/api/notifications/{notificationId}': { delete: [200, 400, 401, 500] },
  };
  const ajv = new Ajv({ strict: false, allErrors: true }); addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(expected).sort());
  for (const [route, methods] of Object.entries(expected)) {
    for (const [method, statuses] of Object.entries(methods)) {
      const operation = spec.paths[route][method];
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      assert.deepEqual(Object.keys(operation.responses), statuses.map(String));
      for (const response of Object.values(operation.responses)) for (const media of Object.values(response.content)) compile(media.schema);
    }
  }
  const stream = spec.paths['/api/notifications/stream'].get.responses;
  assert.equal(stream['200'].content['text/event-stream'].schema.type, 'string');
  assert.equal(stream['200'].content['application/json'], undefined);
  assert.ok(stream['401'].content['application/json']);
  const create = compile(spec.paths['/api/notifications'].post.requestBody.content['application/json'].schema);
  const input = { type: '', title: '', message: '', userIds: [] };
  assert.equal(create(input), true);
  for (const data of [null, [], [1, { nested: true }], 'text', 7, true, { key: null }]) assert.equal(create({ ...input, data }), true);
  assert.equal(create({ ...input, userIds: [1.5] }), false);
  const recipient = compile({ $ref: '#/components/schemas/NotificationRecipientEntity' });
  const entry = { id: 1, notificationId: 2, userId: 3, readAt: null };
  assert.equal(recipient(entry), true); assert.equal(recipient({ ...entry, readAt: '2026-01-01T00:00:00.000Z' }), true);
  assert.equal(recipient({ ...entry, readAt: 'invalid' }), false);
  const missing = { ...entry }; delete missing.readAt; assert.equal(recipient(missing), false);
});
