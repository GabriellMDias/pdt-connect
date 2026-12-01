const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const { departmentsOpenApi } = require('../scripts/departments-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('departments export six real operations with distinct CRUD and import access and status codes', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await departmentsOpenApi(), await departmentsOpenApi()]);
  assert.deepEqual(spec, repeated);
  const routes = {
    '/api/departments': { get: ['200', '401'], post: ['201', '400', '401', '409', '500'] },
    '/api/departments/{id}': { get: ['200', '400', '401', '404'],
      patch: ['200', '400', '401', '404', '500'], delete: ['200', '400', '401', '404'] },
    '/api/departments/get-departments-vr': { post: ['201', '500'] },
  };
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(routes).sort());
  const ajv = new Ajv({ strict: false, allErrors: true });
  const components = structuredClone(spec.components);
  for (const name of ['CreateDepartmentDto', 'UpdateDepartmentDto']) {
    const level = components.schemas[name].properties.level;
    assert.equal(level.exclusiveMinimum, true);
    // OpenAPI 3.0 uses a boolean bound. Ajv uses the numeric JSON Schema form.
    level.exclusiveMinimum = level.minimum;
    delete level.minimum;
  }
  const compile = schema => ajv.compile({ ...schema, components });
  for (const [route, methods] of Object.entries(routes)) {
    assert.deepEqual(Object.keys(spec.paths[route]).sort(), Object.keys(methods).sort());
    for (const [method, statuses] of Object.entries(methods)) {
      const operation = spec.paths[route][method];
      assert.ok(operation.summary);
      assert.deepEqual(Object.keys(operation.responses), statuses);
      if (route.endsWith('get-departments-vr')) assert.equal(operation.security, undefined);
      else assert.deepEqual(operation.security, [{ bearer: [] }]);
      if (route.includes('{id}')) {
        const id = operation.parameters.find(parameter => parameter.name === 'id');
        assert.equal(id.schema.type, 'integer');
        assert.equal(id.required, true);
      }
      for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
    }
  }
  const create = compile(spec.paths['/api/departments'].post.requestBody.content['application/json'].schema);
  const input = { costCenterId: 1, description: '', departmentVrId1: -1, departmentVrId2: 0, level: 0.5 };
  assert.equal(create(input), true);
  assert.equal(create({ ...input, level: 0 }), false);
  assert.equal(create({ ...input, costCenterId: '1' }), false);
  const patch = compile(spec.paths['/api/departments/{id}'].patch.requestBody.content['application/json'].schema);
  assert.equal(patch({}), true);
  assert.equal(patch({ description: null }), false);
  const row = { id: 1, ...input, level: 0 };
  const response = compile({ $ref: '#/components/schemas/DepartmentEntity' });
  assert.equal(response(row), true);
  assert.equal(response({ ...row, level: 0.5 }), false);
  assert.equal(compile(spec.paths['/api/departments/get-departments-vr'].post.responses['201'].content['application/json'].schema)([row]), true);
});
