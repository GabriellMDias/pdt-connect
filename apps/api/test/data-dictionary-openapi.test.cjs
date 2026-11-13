const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { dictionaryOpenApi } = require('../scripts/data-dictionary-openapi.cjs');

async function withoutConnections(action) {
  const pg = require('pg');
  const { Server } = require('node:net');
  const originals = [pg.Pool.prototype.connect, pg.Client.prototype.connect, Server.prototype.listen];
  const forbidden = () => { throw new Error('OpenAPI export attempted to connect or listen'); };
  pg.Pool.prototype.connect = pg.Client.prototype.connect = Server.prototype.listen = forbidden;
  try { return await action(); }
  finally { [pg.Pool.prototype.connect, pg.Client.prototype.connect, Server.prototype.listen] = originals; }
}

test('all dictionary operations describe request/response contracts and generate deterministically without connections', async () => {
  const [first, second] = await withoutConnections(async () => [await dictionaryOpenApi(), await dictionaryOpenApi()]);
  assert.deepEqual(second, first);
  const operations = Object.values(first.paths).flatMap((p) => Object.entries(p));
  assert.equal(operations.length, 14);
  const ajv = new Ajv({ strict: false, allErrors: true }); addFormats(ajv);
  for (const [method, operation] of operations) {
    assert(operation.summary);
    assert(operation.security.some((s) => s.bearer));
    for (const status of ['400', '401', '403']) assert(operation.responses[status]?.content?.['application/json']?.schema);
    assert(operation.responses[method === 'post' ? '201' : '200']?.content?.['application/json']?.schema);
    if (operation.requestBody) {
      const schema = operation.requestBody.content['application/json'].schema;
      const validator = ajv.compile({ ...schema, components: first.components });
      assert.equal(typeof validator, 'function');
    }
    for (const response of Object.values(operation.responses)) {
      const schema = response.content?.['application/json']?.schema;
      if (schema) ajv.compile({ ...schema, components: first.components });
    }
  }
  const schema = { $ref: '#/components/schemas/DictionaryFieldResponse', components: first.components };
  const validate = ajv.compile(schema);
  assert.equal(validate({ id: 'incorrect type', nullable: null }), false);
  assert(validate.errors.some((e) => e.keyword === 'required'));
  const previewInput = ajv.compile({ $ref: '#/components/schemas/IntrospectionPreviewDto', components: first.components });
  assert.equal(previewInput({ source: 'VRMASTER', schemaName: 'fixture', objectName: 'unsafe;sql' }), false);
  assert.equal(previewInput({ source: 'VRMASTER', schemaName: 'fixture', objectName: 'child' }), true);
});
