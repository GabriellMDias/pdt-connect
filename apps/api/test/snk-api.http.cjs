const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { HttpService } = require('@nestjs/axios');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { startSankhya } = require('./support/sankhya-upstream.cjs');
const { snkApiOpenApi } = require('../scripts/snk-api-openapi.cjs');
const { SnkApiController } = require('../src/snk-api/snk-api.controller');
const { SnkApiService } = require('../src/snk-api/snk-api.service');
const { ParametersService } = require('../src/config/parameters/parameters.service');

test('Sankhya SQL transport preserves HTTP validation, parameter resolution and provider sessions', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const upstream = await startSankhya();
    try {
      await withEnvironment(fixtureEnvironment(fixture), async () => {
        const system = await createAuthenticatedApplication({
          controllers: [SnkApiController],
          providers: [SnkApiService, ParametersService, { provide: HttpService, useValue: upstream.http }],
          seed: async prisma => {
            await upstream.seedParameters(prisma);
            return {};
          },
        });
        try {
          const http = request(system.app.getHttpServer());
          const validate = responseContract(await snkApiOpenApi());
          const route = '/api/snk-api/execute-query';
          const parameters = system.app.get(ParametersService);
          const sql = 'SELECT SYNTHETIC_VALUE FROM SYNTHETIC_FIXTURE';
          const login = 'MobileLoginSP.login';
          const query = 'DbExplorerSP.executeQuery';
          const logout = 'MobileLoginSP.logout';
          const cycle = [login, query, logout];
          const loginReply = structuredClone(upstream.replies.get(login));
          const queryReply = structuredClone(upstream.replies.get(query));
          const call = async (body = { sql }, { status = 201, bearer } = {}) => {
            const operation = http.post(route).send(body);
            if (bearer) operation.auth(bearer, { type: 'bearer' });
            const response = await operation.expect(status);
            validate('post', route, response);
            return response.body;
          };
          const takeCalls = expected => assert.deepEqual(upstream.calls.splice(0), expected);

          await t.test('administrative masking preserves the password used by the provider login', async () => {
            const code = 'sankhya.password';
            assert.ok((await parameters.getEffectiveByCode(code)).value === '********');
            assert.ok((await parameters.patchValue(code, { value: ' ******** ' })).value === '********');
            await call();
            takeCalls(cycle);
            assert.deepEqual(upstream.queries.splice(0), [sql]);
            assert.deepEqual(upstream.errors, []);
          });

          await t.test('the DTO rejects absent, short and non-string SQL before opening a provider session', async () => {
            for (const body of [{}, { sql: null }, { sql: 12345 }, { sql: [] }, { sql: '1234' }]) {
              await call(body, { status: 400 });
            }
            takeCalls([]);
          });

          await t.test('the anonymous route forwards the literal SQL and discards extra fields', async () => {
            assert.deepEqual(await call({ sql, endpoint: 'ignored', username: 'ignored' }), { meta: [], rows: [], objects: [] });
            takeCalls(cycle);
            await call({ sql: '     ' }, { bearer: 'invalid-jwt' });
            takeCalls(cycle);
            const update = 'UPDATE SYNTHETIC_FIXTURE SET VALUE = 1';
            await call({ sql: update });
            takeCalls(cycle);
            assert.deepEqual(upstream.queries.splice(0), [sql, '     ', update]);
          });

          await t.test('metadata order, numeric conversion, dates, unknown types and raw rows survive HTTP serialization', async () => {
            const metadata = [
              { name: 'TEXT', order: 1, userType: 'S', description: 'Synthetic text', origin: 'fixture' },
              { name: 'INTEGER', order: 2, userType: 'I' },
              { name: 'FLOAT', order: 3, userType: 'F' },
              { name: 'DATE', order: 4, userType: 'D' },
              { name: 'TIMESTAMP', order: 5, userType: 'T' },
              { name: 'TIME', order: 6, userType: 'H' },
              { name: 'OTHER', order: 7, userType: 'CUSTOM' },
            ];
            const rows = [
              [123, '12.75', '2.5', '2026-11-17', '2026-11-17T03:30:00-03:00', '08:05:00', { nested: [true, null] }],
              [null, 'invalid', '', 'invalid-date', null, null, null],
              [],
            ];
            upstream.replies.set(query, { body: { status: '1', responseBody: {
              fieldsMetadata: [...metadata].reverse(), rows, timeQuery: '27ms', timeResultSet: '1ms',
            } } });
            try {
              const body = await call();
              assert.deepEqual(body.meta, metadata);
              assert.deepEqual(body.rows, rows);
              assert.deepEqual(body.objects[0], { TEXT: '123', INTEGER: 12, FLOAT: 2.5,
                DATE: '2026-11-17T00:00:00.000Z', TIMESTAMP: '2026-11-17T06:30:00.000Z',
                TIME: '08:05:00', OTHER: { nested: [true, null] } });
              assert.deepEqual(body.objects[1], { TEXT: null, INTEGER: null, FLOAT: null, DATE: 'invalid-date',
                TIMESTAMP: null, TIME: null, OTHER: null });
              assert.ok(Object.values(body.objects[2]).every(value => value === null));
              assert.equal(body.timeQuery, '27ms');
              assert.equal(body.timeResultSet, '1ms');
              const serialized = JSON.stringify(body);
              for (const secret of [...upstream.parameters.values()].filter(value => typeof value === 'string').slice(-2)) {
                assert.ok(!serialized.includes(secret));
              }
              for (const session of ['synthetic-header-session', 'synthetic-body-session']) assert.ok(!serialized.includes(session));
            } finally {
              upstream.replies.set(query, queryReply);
            }
            takeCalls(cycle);
          });

          await t.test('the login cookie takes precedence and the response body supplies both fallback session formats', async () => {
            await call();
            takeCalls(cycle);
            try {
              upstream.expectCookie('JSESSIONID=synthetic-body-session');
              for (const jsessionid of [{ $: ' synthetic-body-session ' }, 'synthetic-body-session']) {
                upstream.replies.set(login, { body: { status: '1', responseBody: { jsessionid } } });
                await call();
                takeCalls(cycle);
              }
            } finally {
              upstream.replies.set(login, loginReply);
              upstream.expectCookie('JSESSIONID=synthetic-header-session');
            }
          });

          await t.test('missing parameter values and blank credentials fail before any provider request', async () => {
            const definition = await system.prisma.parameterDefinition.findUniqueOrThrow({ where: { code: 'sankhya.username' } });
            await system.prisma.parameterValue.deleteMany({ where: { definitionId: definition.id } });
            try {
              const missing = await call({ sql }, { status: 404 });
              assert.equal(missing.message, "No value set for 'sankhya.username'");
              await parameters.patchValue('sankhya.username', { value: '' });
              assert.equal((await call({ sql }, { status: 400 })).message, 'Parâmetros de credencial ausentes (username/password).');
              takeCalls([]);
            } finally {
              await parameters.patchValue('sankhya.username', { value: upstream.parameters.get('sankhya.username') });
            }
          });

          await t.test('rejected login and missing session keep their errors without starting a query or logout', async () => {
            try {
              upstream.replies.set(login, { body: { status: '0', statusMessage: 'Synthetic login denied' } });
              assert.equal((await call({ sql }, { status: 401 })).message, 'Synthetic login denied');
              takeCalls([login]);
              upstream.replies.set(login, { body: { status: '1' } });
              assert.equal((await call({ sql }, { status: 500 })).message, 'Não foi possível obter o JSESSIONID.');
              takeCalls([login]);
            } finally {
              upstream.replies.set(login, loginReply);
            }
          });

          await t.test('query rejection, burst limits and transport failures still attempt logout', async () => {
            const cases = [
              [{ body: { status: '0', statusMessage: 'Synthetic SQL rejected' } }, 400, 'Synthetic SQL rejected'],
              [{ body: { status: '0', tsError: { tsErrorCode: 'SYNTHETIC_CODE' } } }, 400, 'SYNTHETIC_CODE'],
              [{ body: { status: '1', responseBody: { burstLimit: true } } }, 400,
                'Limite de burst atingido pela Sankhya (burstLimit). Tente novamente em instantes.'],
              [{ body: { status: '1', responseBody: { rows: {} } } }, 500, 'Internal server error'],
              ['disconnect', 500, 'Internal server error'],
            ];
            try {
              for (const [reply, status, message] of cases) {
                upstream.replies.set(query, reply);
                assert.equal((await call({ sql }, { status })).message, message);
                takeCalls(cycle);
              }
            } finally {
              upstream.replies.set(query, queryReply);
            }
          });

          await t.test('the provider body determines success even on HTTP 503 and missing result arrays default to empty', async () => {
            try {
              upstream.replies.set(query, { httpStatus: 503, body: { status: '1' } });
              assert.deepEqual(await call(), { meta: [], rows: [], objects: [] });
              takeCalls(cycle);
            } finally {
              upstream.replies.set(query, queryReply);
            }
          });

          await t.test('a failed logout preserves the successful result and the original query error', async () => {
            const reply = upstream.replies.get(logout);
            upstream.replies.set(logout, 'disconnect');
            try {
              assert.deepEqual(await call(), { meta: [], rows: [], objects: [] });
              takeCalls(cycle);
              upstream.replies.set(query, { body: { status: '0', statusMessage: 'Original synthetic query error' } });
              assert.equal((await call({ sql }, { status: 400 })).message, 'Original synthetic query error');
              takeCalls(cycle);
            } finally {
              upstream.replies.set(query, queryReply);
              upstream.replies.set(logout, reply);
            }
          });
          assert.deepEqual(upstream.errors, []);
        } finally {
          await system.close();
        }
      });
    } finally {
      await upstream.close();
    }
  } finally {
    await fixture.close();
  }
});
