const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { permissionsOpenApi } = require('../scripts/permissions-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('permissions export grouped grants and the actual PATCH status without connecting', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await permissionsOpenApi(), await permissionsOpenApi()]);
  assert.deepEqual(spec, repeated);
  const expected = {
    '/api/permissions': { get: [200, 401, 403] },
    '/api/permissions/{userId}': { get: [200, 400, 401, 403, 404], patch: [200, 400, 401, 403, 404, 409, 500] },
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
    }
  }
  assert.equal(spec.components.schemas.PermissionErrorEntity.properties.code, undefined);
  for (const method of ['get', 'patch']) {
    const responses = spec.paths['/api/permissions/{userId}'][method].responses;
    const notFound = compile(responses[404].content['application/json'].schema);
    const missing = { statusCode: 404, message: 'Usuário não encontrado.', code: 'permission_user_not_found' };
    assert.equal(notFound(missing), true);
    assert.equal(notFound({ ...missing, code: 'unknown' }), false);
  }
  const validate = compile({ $ref: '#/components/schemas/UserPermissionEntity' });
  const grant = { code: 'synthetic:read', global: true, stores: [1, 2], useStorePermission: true, groupPath: 'geral/synthetic' };
  assert.equal(validate({ userId: 1, permissions: [grant] }), true);
  assert.equal(validate({ userId: 1, permissions: [] }), true);
  assert.equal(validate({ userId: 1, permissions: ['synthetic:read'] }), false);
  assert.equal(validate([{ userId: 1, permissions: [] }]), false);
  for (const key of Object.keys(grant)) {
    const incomplete = { ...grant }; delete incomplete[key];
    assert.equal(validate({ userId: 1, permissions: [incomplete] }), false);
  }
  const catalog = compile({ $ref: '#/components/schemas/PermissionEntity' });
  const permission = { id: 1, code: 'synthetic:read', label: 'Synthetic', useStorePermission: true,
    groupPath: 'geral/synthetic', sourceType: 'STATIC', sourceId: null, active: true };
  assert.equal(catalog(permission), true);
  assert.equal(catalog({ ...permission, groupPath: null }), false);
  const patch = spec.paths['/api/permissions/{userId}'].patch;
  assert.equal(patch.responses['201'], undefined);
  assert.equal(patch.requestBody.required, true);
  const accepts = compile(patch.requestBody.content['application/json'].schema);
  const input = { permissionsCode: ['synthetic:read'], enable: false };
  for (const body of [input, { ...input, storeId: null }, { ...input, storeId: 1, enable: true }, { ...input, permissionsCode: [] }]) {
    assert.equal(accepts(body), true, ajv.errorsText(accepts.errors));
  }
  for (const body of [{}, { enable: true }, { permissionsCode: [] },
    ...[null, 0, 'false'].map(enable => ({ ...input, enable })),
    ...[null, [null], [1], [''], ['  '], ['a', 'a']].map(permissionsCode => ({ ...input, permissionsCode })),
    ...[true, 0, -1, 1.1, 2147483648].map(storeId => ({ ...input, storeId }))]) {
    assert.equal(accepts(body), false, JSON.stringify(body));
  }
});
