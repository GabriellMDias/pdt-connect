const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { dailyResultConsolidationOpenApi } = require('../scripts/daily-result-consolidation-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('monthly result consolidation exports four operations and both HTTP 400 shapes', async () => {
  const [spec, repeated] = await withoutConnections(async () => [
    await dailyResultConsolidationOpenApi(), await dailyResultConsolidationOpenApi(),
  ]);
  assert.deepEqual(spec, repeated);
  const preview = '/api/dre/consolidation/dry-run';
  const expected = {
    [preview]: ['post', 201, 'DailyResultConsolidationPreviewEntity'],
    '/api/dre/consolidation/confirm': ['post', 200, 'DailyResultConsolidationReceiptEntity'],
    '/api/dre/monthly-result-consolidations': ['get', 200, 'MonthlyResultConsolidationStatusEntity'],
    '/api/dre/monthly-result-consolidations/reverse': ['post', 200, 'MonthlyResultConsolidationReversalEntity'],
  };
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(expected).sort());
  const ajv = new Ajv({ strict: false });
  addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const [route, [method, status, model]] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(spec.paths[route]), [method]);
    const operation = spec.paths[route][method];
    assert.ok(operation.summary);
    assert.deepEqual(operation.security, [{ bearer: [] }]);
    const schema = operation.responses[status].content['application/json'].schema;
    assert.equal((schema.items ?? schema).$ref, '#/components/schemas/' + model);
    for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
    for (const media of Object.values(operation.requestBody?.content ?? {})) compile(media.schema);
  }
  assert.equal(spec.paths[preview].post.responses[200], undefined);
  const accepts = compile(spec.paths[preview].post.requestBody.content['application/json'].schema);
  assert.equal(accepts({ month: '2026-10', storeId: 2, lineIds: 'recCom,recBruta' }), true);
  assert.equal(accepts({ month: '2026-10', storeId: 2, lineIds: ['recBruta'] }), true);
  assert.equal(accepts({ month: '2026-10' }), false);
  const fiscalError = compile(spec.paths[preview].post.responses[400].content['application/json'].schema);
  assert.equal(fiscalError({ statusCode: 400, message: ['Informe o mês.'] }), true);
  assert.equal(fiscalError({
    message: 'Integração pendente.',
    fiscalIntegration: { status: 'ERROR', missingDates: ['2026-10-09'], notFinalizedDates: [] },
  }), true);
});
