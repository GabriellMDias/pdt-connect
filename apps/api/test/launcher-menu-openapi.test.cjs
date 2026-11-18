const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { launcherMenuOpenApi } = require('../scripts/launcher-menu-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('launcher menu exports four operations, effective nulls and timestamps without connections', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await launcherMenuOpenApi(), await launcherMenuOpenApi()]);
  assert.deepEqual(spec, repeated);
  const expected = {
    '/api/launcher-menu/sections': { get: [200, 401, 500], post: [201, 400, 401, 403, 500] },
    '/api/launcher-menu/sections/{id}': { patch: [200, 400, 401, 403, 404, 500], delete: [200, 400, 401, 403, 404, 409, 500] },
  };
  const ajv = new Ajv({ strict: false, allErrors: true }); addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(expected).sort());
  for (const [route, methods] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(spec.paths[route]).sort(), Object.keys(methods).sort());
    for (const [method, statuses] of Object.entries(methods)) {
      const operation = spec.paths[route][method];
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      assert.deepEqual(Object.keys(operation.responses), statuses.map(String));
      for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
      if (method !== 'get') assert.match(operation.description, /reports:manter OU dashboards:manter/);
    }
  }
  const create = compile(spec.paths['/api/launcher-menu/sections'].post.requestBody.content['application/json'].schema);
  const body = { label: 'Synthetic', iconKey: 'assessment', sortOrder: 0 };
  assert.equal(create(body), true); assert.equal(create({ ...body, parentMenuKey: null }), true);
  for (const invalid of [{}, { ...body, label: null }, { ...body, iconKey: 'unknown' }, { ...body, sortOrder: 1.5 }, { ...body, sortOrder: 10001 }]) assert.equal(create(invalid), false);
  const update = compile(spec.paths['/api/launcher-menu/sections/{id}'].patch.requestBody.content['application/json'].schema);
  for (const value of [{}, { label: null }, { parentMenuKey: null }, { iconKey: null }, { sortOrder: null }]) assert.equal(update(value), true);
  const entity = compile({ $ref: '#/components/schemas/LauncherMenuSectionEntity' });
  const entry = { id: '00000000-0000-4000-8000-000000000001', key: 'menu-section:synthetic', label: 'Synthetic', parentMenuKey: null,
    iconKey: 'legacy-icon', sortOrder: 20000, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
  assert.equal(entity(entry), true);
  const missing = { ...entry }; delete missing.parentMenuKey; assert.equal(entity(missing), false);
  assert.equal(entity({ ...entry, createdAt: 'invalid' }), false);
  const deleted = compile({ $ref: '#/components/schemas/LauncherMenuSectionDeletedEntity' });
  assert.equal(deleted({ id: entry.id, deleted: true }), true);
  assert.equal(deleted({ id: entry.id, deleted: false }), false);
});
