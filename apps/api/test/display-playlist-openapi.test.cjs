const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { displayPlaylistOpenApi } = require('../scripts/display-playlist-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Display playlist operations export their actual routes, guards and nullable data without connecting', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await displayPlaylistOpenApi(), await displayPlaylistOpenApi()]);
  assert.deepEqual(spec, repeated);
  const root = '/api/displays/{displayId}/playlists';
  const expected = {
    [root]: { get: 200, post: 201 },
    [root + '/order']: { patch: 200 },
    [root + '/{assignmentId}/active']: { patch: 200 },
    [root + '/{assignmentId}']: { delete: 200, patch: 200 },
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
      assert.deepEqual(operation.parameters.map(param => param.name).sort(),
        route.includes('{assignmentId}') ? ['assignmentId', 'displayId'] : ['displayId']);
      assert.ok(operation.parameters.every(param => param.in === 'path' && param.required && param.schema.format === 'uuid'));
      assert.ok(operation.responses[success]);
      for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
      if (operation.requestBody) compile(operation.requestBody.content['application/json'].schema);
    }
  }
  const schemas = spec.components.schemas;
  assert.ok(schemas.DisplayPlaylistScheduleEntity.required.includes('dailyStartTime'));
  assert.equal(schemas.DisplayPlaylistScheduleEntity.properties.dailyStartTime.nullable, true);
  assert.equal(schemas.DisplayPlaylistScheduleDto.properties.weekdays.items.type, 'integer');
  const order = compile(schemas.ReorderDisplayPlaylistAssignmentsDto);
  const id = '00000000-0000-4000-8000-000000000001';
  assert.equal(order({ assignmentIds: [id] }), true);
  assert.equal(order({ assignmentIds: [id, id] }), false);
  assert.equal(order({ assignmentIds: [] }), false);
});
