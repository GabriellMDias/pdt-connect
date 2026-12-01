const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { accountOpenApi } = require('../scripts/account-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('account exports the own profile without hash and write-only password input without connections', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await accountOpenApi(), await accountOpenApi()]);
  assert.deepEqual(spec, repeated);
  const expected = { '/api/account/me': { get: [200, 401, 404, 500] }, '/api/account/password': { patch: [200, 400, 401, 404, 500] } };
  const ajv = new Ajv({ strict: false, allErrors: true }); addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(expected).sort());
  for (const [route, methods] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(spec.paths[route]), Object.keys(methods));
    for (const [method, statuses] of Object.entries(methods)) {
      const operation = spec.paths[route][method];
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      assert.deepEqual(Object.keys(operation.responses), statuses.map(String));
      for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
    }
  }
  const user = spec.components.schemas.UserEntity;
  assert.equal(user.properties.password, undefined);
  assert.equal(user.properties.codigoUsuarioVrMaster.type, 'integer');
  const input = compile(spec.paths['/api/account/password'].patch.requestBody.content['application/json'].schema);
  const body = { currentPassword: 'fixture-only', newPassword: 'synthetic-new', confirmNewPassword: 'synthetic-new' };
  assert.equal(input(body), true);
  for (const invalid of [{}, { ...body, currentPassword: null }, { ...body, newPassword: 'short' }, { ...body, confirmNewPassword: 1 }]) assert.equal(input(invalid), false);
  for (const field of ['currentPassword', 'newPassword', 'confirmNewPassword']) assert.equal(spec.components.schemas.ChangePasswordDto.properties[field].writeOnly, true);
  assert.match(spec.paths['/api/account/password'].patch.description, /não invalida o JWT comum/);
});
