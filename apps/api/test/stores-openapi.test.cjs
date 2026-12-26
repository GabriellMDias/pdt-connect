const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const { storesOpenApi } = require('../scripts/stores-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('stores export seven operations with CRUD permissions, nullable history and provider CNPJ types', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await storesOpenApi(), await storesOpenApi()]);
  assert.deepEqual(spec, repeated);
  const expected = {
    '/api/stores': { get: ['consultar', 200, 401, 403], post: ['incluir', 201, 400, 401, 403, 409, 500] },
    '/api/stores/options': { get: [null, 200, 401] },
    '/api/stores/{id}': { get: ['consultar', 200, 400, 401, 403, 404],
      patch: ['editar', 200, 400, 401, 403, 404, 409, 500], delete: ['excluir', 200, 400, 401, 403, 404] },
    '/api/stores/get-stores-vr': { post: ['editar', 201, 401, 403, 500] },
  };
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(expected).sort());
  const components = structuredClone(spec.components);
  for (const name of ['CreateStoreDto', 'UpdateStoreDto']) {
    const id = components.schemas[name].properties.id;
    assert.equal(id.exclusiveMinimum, true);
    // OpenAPI 3.0 expresses this bound as a boolean. Ajv needs a numeric bound.
    id.exclusiveMinimum = id.minimum;
    delete id.minimum;
  }
  const ajv = new Ajv({ strict: false, allErrors: true });
  const compile = schema => ajv.compile({ ...schema, components });
  for (const [route, methods] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(spec.paths[route]).sort(), Object.keys(methods).sort());
    for (const [method, [permission, ...statuses]] of Object.entries(methods)) {
      const operation = spec.paths[route][method];
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      if (permission) assert.match(operation.description, new RegExp('stores:' + permission));
      assert.deepEqual(Object.keys(operation.responses), statuses.map(String));
      for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
    }
  }
  const remove = spec.paths['/api/stores/{id}'].delete;
  assert.match(remove.description, /permissões vinculadas.*impedem a exclusão/i);
  assert.match(remove.responses['400'].description, /permissões/i);
  assert.match(remove.responses['400'].description, /parâmetros/i);
  assert.match(spec.paths['/api/stores/{id}'].patch.description, /chave dos parâmetros/i);
  const row = { id: 1, cnpj: 'synthetic', storeName: null, description: null, activeStatus: null };
  assert.equal(compile({ $ref: '#/components/schemas/StoreEntity' })(row), true);
  const input = compile(spec.paths['/api/stores'].post.requestBody.content['application/json'].schema);
  const body = { id: 1.5, cnpj: '', storeName: '', description: '', activeStatus: false };
  assert.equal(input(body), true);
  assert.equal(input({ ...body, id: 0 }), false);
  assert.equal(input({ ...body, storeName: 'x'.repeat(51) }), false);
  assert.equal(input({ ...body, activeStatus: null }), false);
  const patch = compile(spec.paths['/api/stores/{id}'].patch.requestBody.content['application/json'].schema);
  assert.equal(patch({ description: null, storeName: null, activeStatus: null }), true);
  const imported = compile(spec.paths['/api/stores/get-stores-vr'].post.responses['201'].content['application/json'].schema);
  assert.equal(imported([{ id: 1, description: null, cnpj: 123 }]), true);
  assert.equal(imported([{ id: 1, description: 'Synthetic', cnpj: '00123' }]), true);
  assert.equal(imported([{ id: 1, description: 'Synthetic', cnpj: null }]), false);
  const options = spec.paths['/api/stores/options'].get.parameters;
  assert.equal(options.length, 1);
  assert.equal(options[0].name, 'permissionCode');
  assert.equal(options[0].required, false);
});
