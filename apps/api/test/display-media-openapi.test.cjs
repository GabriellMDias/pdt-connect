const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { displayMediaOpenApi } = require('../scripts/display-media-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Display media exports its twelve authenticated operations, multipart and binary preview', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await displayMediaOpenApi(), await displayMediaOpenApi()]);
  assert.deepEqual(spec, repeated);
  const root = '/api/display-media';
  const expected = {
    [root]: { get: 200 },
    [root + '/images']: { post: 201 },
    [root + '/videos']: { post: 201 },
    [root + '/{id}/content']: { get: 200 },
    [root + '/playlists']: { get: 200, post: 201 },
    [root + '/playlists/{id}']: { get: 200, patch: 200, delete: 200 },
    [root + '/playlists/{id}/items']: { post: 201 },
    [root + '/playlists/{id}/items/order']: { patch: 200 },
    [root + '/playlists/{id}/items/{itemId}']: { delete: 200 },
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
      for (const response of Object.values(operation.responses)) {
        for (const media of Object.values(response.content ?? {})) compile(media.schema);
      }
      for (const media of Object.values(operation.requestBody?.content ?? {})) compile(media.schema);
    }
  }
  for (const route of [root + '/images', root + '/videos']) {
    const upload = spec.paths[route].post;
    assert.deepEqual(upload.requestBody.content['multipart/form-data'].schema.required, ['file']);
    assert.ok(upload.responses['413']);
  }
  const preview = spec.paths[root + '/{id}/content'].get.responses;
  assert.equal(preview['200'].content['image/png'].schema.format, 'binary');
  assert.equal(preview['206'].content['video/mp4'].schema.format, 'binary');
  assert.ok(preview['206'].headers['Content-Range']);
  assert.equal(preview['304'].content, undefined);
  const { schemas } = spec.components;
  assert.equal(schemas.DisplayMediaEntity.properties.sizeBytes.type, 'string');
  assert.equal(schemas.DisplayMediaEntity.properties.durationSeconds.nullable, true);
  assert.equal(schemas.DeletedDisplayMediaPlaylistEntity.properties.deleted.type, 'boolean');
  assert.equal(compile(schemas.CreateDisplayMediaPlaylistDto)({ title: 'Synthetic' }), true);
});
