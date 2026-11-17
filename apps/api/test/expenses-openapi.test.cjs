const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { expensesOpenApi } = require('../scripts/expenses-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('expenses export ten declared operations and distinguish reachable responses from legacy failures', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await expensesOpenApi(), await expensesOpenApi()]);
  assert.deepEqual(spec, repeated);
  const expected = {
    '/api/expenses': { get: [200, 401], post: [201, 400, 401, 500] },
    '/api/expenses/{id}': { get: [200, 400, 401, 404], patch: [200, 400, 401, 404, 500], delete: [200, 400, 401, 404] },
    '/api/expenses/pre-expenses': { get: [200, 400, 401], post: [201, 400, 401, 500] },
    '/api/expenses/pre-expenses/{id}': { get: [200, 400, 401, 404],
      patch: [200, 400, 401, 404, 500], delete: [200, 400, 401, 404] },
  };
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(expected).sort());
  for (const [route, methods] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(spec.paths[route]).sort(), Object.keys(methods).sort());
    for (const [method, statuses] of Object.entries(methods)) {
      const operation = spec.paths[route][method];
      const bearer = { bearer: [] };
      assert.deepEqual(operation.security, route.includes('/pre-expenses') ? [bearer, bearer] : [bearer]);
      assert.deepEqual(Object.keys(operation.responses), statuses.map(String));
      for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
    }
  }
  const parent = { id: 1, storeId: 1, description: '', expenseTypeId: 1, date: '2026-01-15T00:00:00.000Z', value: 1.23 };
  const expense = compile({ $ref: '#/components/schemas/ExpenseEntity' });
  assert.equal(expense(parent), true);
  assert.equal(expense({ ...parent, date: 'invalid' }), false);
  const detail = compile({ $ref: '#/components/schemas/ExpenseDetailEntity' });
  assert.equal(detail(parent), false);
  assert.equal(detail({ ...parent, store: { id: 1, cnpj: 'synthetic', description: null, storeName: null, activeStatus: null } }), true);
  const pre = compile({ $ref: '#/components/schemas/PreExpenseEntity' });
  assert.equal(pre({ id: 1, storeId: 1, description: '', expenseTypeId: 1, isActived: false }), true);
  assert.equal(pre({ id: 1, storeId: 1, description: '', expenseTypeId: 1 }), false);
  for (const entity of ['ExpenseEntity', 'ExpenseDetailEntity', 'PreExpenseEntity']) {
    assert.equal(spec.components.schemas[entity].properties.apportionments, undefined);
  }
  for (const route of ['/api/expenses', '/api/expenses/pre-expenses']) {
    const operation = spec.paths[route].post;
    assert.match(operation.description, /apportionments.*500/);
    assert.match(operation.responses['201'].description, /impede o sucesso atual/);
    const dto = compile(operation.requestBody.content['application/json'].schema);
    const body = route.endsWith('pre-expenses') ? { storeId: 1, expenseTypeId: 1, description: '', isActived: false } : parent;
    assert.equal(dto(body), false);
    assert.equal(dto({ ...body, apportionments: [] }), true);
  }
  assert.match(spec.paths['/api/expenses/pre-expenses'].get.description, /interceptar.*400/);
});
