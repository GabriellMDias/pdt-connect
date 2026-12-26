const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const axios = require('axios');
const { HttpService } = require('@nestjs/axios');

async function startSankhya({ metadata = [], checkSql = () => {} } = {}) {
  const username = 'synthetic-sankhya-user';
  const password = 'synthetic-sankhya-password';
  const headerSession = 'synthetic-header-session';
  const bodySession = 'synthetic-body-session';
  const calls = [];
  const queries = [];
  const errors = [];
  const login = 'MobileLoginSP.login';
  const query = 'DbExplorerSP.executeQuery';
  const logout = 'MobileLoginSP.logout';
  const replies = new Map([
    [login, { headers: { 'Set-Cookie': [`JSESSIONID=${headerSession}; HttpOnly`] },
      body: { status: '1', responseBody: { jsessionid: { $: bodySession } } } }],
    [query, { body: { status: '1', responseBody: { fieldsMetadata: metadata, rows: [] } } }],
    [logout, { body: { status: '1' } }],
  ]);
  let expectedCookie = `JSESSIONID=${headerSession}`;
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const serviceName = url.searchParams.get('serviceName');
      assert.equal(req.method, 'POST');
      assert.equal(url.pathname, '/mge/service.sbr');
      assert.equal(url.searchParams.get('outputType'), 'json');
      assert.equal(payload.serviceName, serviceName);
      assert.ok(replies.has(serviceName));
      calls.push(serviceName);
      if (serviceName === login) {
        assert.ok(payload.requestBody.NOMUSU.$ === username && payload.requestBody.INTERNO.$ === password);
        assert.equal(payload.requestBody.KEEPCONNECTED.$, 'N');
      } else {
        assert.ok(req.headers.cookie === expectedCookie);
        if (serviceName === query) {
          checkSql(payload.requestBody.sql);
          queries.push(payload.requestBody.sql);
        }
      }
      const reply = replies.get(serviceName);
      if (reply === 'disconnect') return req.socket.destroy();
      res.writeHead(reply.httpStatus ?? 200, { 'Content-Type': 'application/json', ...reply.headers });
      res.end(JSON.stringify({ serviceName, ...reply.body }));
    } catch {
      errors.push('Unexpected synthetic Sankhya request');
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: '0', statusMessage: 'Unexpected fixture request' }));
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const parameters = new Map([
    ['sankhya.base_url', 'http://127.0.0.1'],
    ['sankhya.port', String(server.address().port)],
    ['sankhya.username', username],
    ['sankhya.password', password],
  ]);
  return {
    calls, queries, errors, replies, parameters, headerSession, bodySession,
    services: { login, query, logout },
    http: new HttpService(axios.create({ proxy: false, maxRedirects: 0, timeout: 5000 })),
    expectCookie(value) { expectedCookie = value; },
    async seedParameters(prisma) {
      for (const [code, value] of parameters) {
        await prisma.parameterDefinition.create({ data: {
          code, description: 'Synthetic Sankhya parameter', scope: 'GLOBAL',
          type: code === 'sankhya.port' ? 'INT' : 'STRING',
          values: { create: { tenantKey: 'GLOBAL', value: String(value) } },
        } });
      }
    },
    async close() {
      const closed = new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      server.closeAllConnections();
      await closed;
    },
  };
}

module.exports = { startSankhya };
