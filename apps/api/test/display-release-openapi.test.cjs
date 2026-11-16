const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { displayReleaseOpenApi } = require('../scripts/display-release-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Display releases export the actual nine public, operator and device operations without connections', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await displayReleaseOpenApi(), await displayReleaseOpenApi()]);
  assert.deepEqual(spec, repeated);
  const root = '/api/display-updates/android';
  const expected = {
    [root + '/releases']: ['get', 'post'],
    [root + '/releases/{id}']: ['delete', 'patch'],
    [root + '/releases/{id}/download']: ['get'],
    [root + '/latest']: ['get'],
    [root + '/latest/download']: ['get'],
    [root + '/public/releases/{id}/download']: ['get'],
    '/api/displays/app-release': ['get'],
  };
  assert.deepEqual(Object.fromEntries(Object.entries(spec.paths).map(([path, methods]) => [path, Object.keys(methods).sort()])), expected);
  const ajv = new Ajv({ strict: false });
  addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const [path, methods] of Object.entries(spec.paths)) {
    const authenticated = path === '/api/displays/app-release' || path.startsWith(root + '/releases');
    for (const operation of Object.values(methods)) {
      assert.ok(operation.summary);
      assert.equal(Boolean(operation.security?.some(requirement => requirement.bearer)), authenticated);
      for (const response of Object.values(operation.responses)) {
        for (const media of Object.values(response.content ?? {})) compile(media.schema);
      }
      for (const media of Object.values(operation.requestBody?.content ?? {})) compile(media.schema);
    }
  }

  const upload = spec.paths[root + '/releases'].post;
  assert.deepEqual(upload.requestBody.content['multipart/form-data'].schema.required, ['file', 'versionName', 'buildNumber']);
  assert.ok(upload.responses['201']);
  assert.equal(spec.paths[root + '/releases/{id}'].delete.responses['204'].content, undefined);
  const download = spec.paths[root + '/public/releases/{id}/download'].get;
  assert.equal(download.responses['200'].content['application/vnd.android.package-archive'].schema.format, 'binary');
  assert.equal(download.responses['304'].content, undefined);
  const metadata = {
    product: 'pdt-display', platform: 'android', versionName: '1.2.0', buildNumber: 12, versionCode: 12, changelog: null,
    publishedAt: null, required: false, fileSizeBytes: 100, sha256: 'a'.repeat(64),
    downloadUrl: 'https://example.invalid/api/display-updates/android/public/releases/1/download',
  };
  const publicSchema = compile(spec.paths[root + '/latest'].get.responses['200'].content['application/json'].schema);
  const deviceSchema = compile(spec.paths['/api/displays/app-release'].get.responses['200'].content['application/json'].schema);
  assert.equal(publicSchema(metadata), true);
  assert.equal(publicSchema({ ...metadata, product: 'pdt-mobile' }), false);
  assert.equal(deviceSchema(metadata), false);
  assert.equal(deviceSchema({ ...metadata, serverTime: '2026-11-16T12:00:00.000Z' }), true);
});
