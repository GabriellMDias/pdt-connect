const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { mobileReleaseOpenApi } = require('../scripts/mobile-release-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('PDT Mobile exports six operations with separate operator and public contracts', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await mobileReleaseOpenApi(), await mobileReleaseOpenApi()]);
  assert.deepEqual(spec, repeated);
  const root = '/api/mobile-updates/android';
  const expected = {
    [root + '/releases']: ['get', 'post'],
    [root + '/releases/{id}']: ['patch'],
    [root + '/releases/{id}/download']: ['get'],
    [root + '/latest']: ['get'],
    [root + '/latest/download']: ['get'],
  };
  assert.deepEqual(Object.fromEntries(Object.entries(spec.paths).map(([path, methods]) => [path, Object.keys(methods).sort()])), expected);
  const ajv = new Ajv({ strict: false });
  addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const operation of Object.values(methods)) {
      assert.ok(operation.summary);
      assert.deepEqual(operation.security, path.startsWith(root + '/releases') ? [{ bearer: [] }] : undefined);
      for (const response of Object.values(operation.responses)) {
        for (const media of Object.values(response.content ?? {})) compile(media.schema);
      }
      for (const media of Object.values(operation.requestBody?.content ?? {})) compile(media.schema);
    }
  }
  const upload = spec.paths[root + '/releases'].post;
  assert.deepEqual(upload.requestBody.content['multipart/form-data'].schema.required, ['file', 'versionName', 'buildNumber']);
  assert.ok(upload.responses['201']);
  assert.ok(upload.responses['413']);
  for (const route of [root + '/releases/{id}/download', root + '/latest/download']) {
    const { responses } = spec.paths[route].get;
    for (const status of [200, 206]) {
      assert.equal(responses[status].content['application/vnd.android.package-archive'].schema.format, 'binary');
    }
    assert.ok(responses['206'].headers['Content-Range']);
    assert.equal(responses['304'].content, undefined);
  }
  assert.deepEqual(spec.components.schemas.MobileLatestReleaseEntity.properties.product.enum, ['pdt-mobile']);
  assert.deepEqual(spec.components.schemas.MobileAdminReleaseEntity.properties.product.enum, ['pdt-mobile']);
});
