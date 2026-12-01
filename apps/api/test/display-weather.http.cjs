const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { loadSource } = require('../../../scripts/documentation/runtime.cjs');
const { fixtureEnvironment } = require('./support/authenticated-application.cjs');
const { createDisplayApplication } = require('./support/display-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { displayDeviceOpenApi } = require('../scripts/display-device-openapi.cjs');
const { HttpService } = require('@nestjs/axios');
const axios = require('axios');
const { DisplayWeatherService } = require('../src/display-weather/display-weather.service');
const { WeatherApiProvider } = require('../src/display-weather/weatherapi.provider');
const { ParametersService } = require('../src/config/parameters/parameters.service');

const weatherRoute = '/api/displays/weather';
const weatherKey = 'synthetic-weather-key';
const sp = { city: 'Cidade sintética A', state: 'SP', cityCode: 3550308 };
const pr = { city: 'Cidade sintética B', state: 'PR', cityCode: 4106902 };

function observation(query, temperatureC = 24.5) {
  const [city, state] = query.split(', ');
  return {
    status: 200,
    body: {
      location: { name: city, region: state },
      current: { temp_c: temperatureC, is_day: 1, last_updated_epoch: Math.floor(Date.now() / 1_000),
        condition: { text: 'Nublado', code: 1006 } },
    },
  };
}

async function createWeatherUpstream() {
  const requests = [];
  let respond = observation;
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    requests.push({ path: url.pathname, ...Object.fromEntries(url.searchParams) });
    const reply = respond(url.searchParams.get('q'));
    if (reply === 'wait') return;
    if (reply === 'disconnect') return req.socket.destroy();
    res.writeHead(reply.status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(reply.body));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const http = axios.create({ proxy: false });
  http.interceptors.request.use(config => {
    assert.equal(config.url, 'https://api.weatherapi.com/v1/current.json');
    config.url = `http://127.0.0.1:${server.address().port}/v1/current.json`;
    return config;
  });
  return {
    requests,
    http: new HttpService(http),
    setResponse: next => { respond = next; },
    async close() {
      const closed = new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      server.closeAllConnections();
      await closed;
    },
  };
}

test('Display weather scopes location, protects the provider key and preserves cached observations for the TV', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    const upstream = await createWeatherUpstream();
    try {
      await withEnvironment({ ...fixtureEnvironment(fixture), DISPLAY_AUTH_SECRET: 'synthetic-weather-fixture',
        DISPLAY_PAIRING_CODE_TTL_SECONDS: '600', DISPLAY_PAIRING_DELIVERY_TTL_SECONDS: '86400',
        DISPLAY_PAIRING_RATE_LIMIT: '1000', DISPLAY_PAIRING_RATE_WINDOW_SECONDS: '900',
        DISPLAY_WEATHER_CACHE_TTL_SECONDS: '900', DISPLAY_WEATHER_STALE_SECONDS: '7200',
        DISPLAY_WEATHER_HTTP_TIMEOUT_MS: '1500' }, async () => {
        const system = await createDisplayApplication({ providers: [DisplayWeatherService, WeatherApiProvider, ParametersService,
          { provide: HttpService, useValue: upstream.http }] });
        try {
          await system.app.listen(0, '127.0.0.1');
          const apiUrl = `${await system.app.getUrl()}/api`;
          const client = loadSource('apps/pdt-display/src/display/display-api.ts', {
            mocks: { '../config/env': { ENV: { API_URL: apiUrl } } },
          });
          const displayWeather = loadSource('apps/pdt-display/src/weather/display-weather.ts');
          const http = request(system.app.getHttpServer());
          const validate = responseContract(await displayDeviceOpenApi());
          const parameters = system.app.get(ParametersService);
          const tokens = {};
          for (const role of ['editor', 'linker']) {
            const response = await http.post('/api/auth/login')
              .send({ email: system.users[role].email, password: system.password }).expect(201);
            tokens[role] = response.body.accessToken;
          }

          const admin = async (method, suffix, body, status = 200, token = tokens.editor) => {
            const response = await http[method](`/api/displays${suffix}`).auth(token, { type: 'bearer' }).send(body).expect(status);
            return response.body;
          };
          const configureLocation = (id, location, revision = 1) => admin('patch', `/${id}`, {
            name: 'Tela de clima', listTransitionSeconds: 15, promoTransitionSeconds: 10,
            theme: 'DEFAULT', verticalLayout: false, showLogo: true, promotionalOnly: false, showNews: false,
            expectedConfigurationRevision: revision, locationCityName: location.city,
            locationState: location.state, locationCityCode: location.cityCode,
          });
          const link = async (name, location) => {
            const display = await admin('post', '', { name }, 201);
            if (location) await configureLocation(display.id, location);
            const session = await client.requestPairing(randomUUID());
            await admin('post', `/${display.id}/link`, { code: session.pairingCode }, 200, tokens.linker);
            const credential = await client.getPairingStatus(session);
            assert.equal(credential.displayId, display.id);
            return { display, credential };
          };
          const weather = async (token, status = 200, query = {}) => {
            const operation = http.get(weatherRoute).query(query);
            if (token) operation.auth(token, { type: 'bearer' });
            const response = await operation.expect(status);
            validate('get', weatherRoute, response);
            assert.ok(!response.text.includes(weatherKey));
            assert.ok(!response.text.includes('upstream-private-detail'));
            return response.body;
          };
          const consume = async credential => {
            const body = await client.getDisplayWeather(credential);
            validate('get', weatherRoute, { status: 200, body });
            assert.ok(!JSON.stringify(body).includes(weatherKey));
            return body;
          };

          await t.test('rejects missing or operator credentials and ignores query locations on an unconfigured TV', async () => {
            const tv = await link('Sem localização');
            assert.equal((await weather(undefined, 401)).code, 'display_credential_missing');
            assert.equal((await weather(tokens.editor, 401)).code, 'display_credential_invalid');
            assert.equal((await weather('pdt_display_invalid', 401)).code, 'display_credential_invalid');
            const missing = await weather(tv.credential.deviceToken, 400, { state: sp.state, city: sp.city, cityCode: sp.cityCode });
            assert.equal(missing.code, 'display_weather_location_missing');
            assert.equal(upstream.requests.length, 0);
          });

          await t.test('reads the global key through ParametersService and keeps it out of responses', async () => {
            const tv = await link('Parâmetro de clima', sp);
            assert.equal((await weather(tv.credential.deviceToken, 503)).code, 'weather_api_key_missing');
            assert.equal(upstream.requests.length, 0);
            const saved = await parameters.patchValue('WEATHER_API_KEY', { value: weatherKey });
            assert.equal(saved.value, '********');
            const result = await parameters.getEffectiveByCode('WEATHER_API_KEY');
            assert.equal(result.value, '********');
            assert.equal(result.source, 'GLOBAL');
          });

          await t.test('the actual TV client shares cache by location and observes an administrative city change', async () => {
            const first = await link('Primeira TV em SP', sp);
            const sameCity = await link('Segunda TV em SP', sp);
            const otherCity = await link('TV no PR', pr);
            const result = await weather(first.credential.deviceToken, 200, { displayId: otherCity.display.id, cityCode: pr.cityCode });
            assert.equal(result.locationKey, 'SP:3550308');
            assert.equal(result.source, 'PROVIDER');
            assert.deepEqual(result.requestedLocation, sp);
            assert.equal(result.weather.temperatureC, 24.5);
            assert.equal(result.weather.conditionCode, 1006);
            assert.deepEqual(upstream.requests.slice(-1)[0], {
              path: '/v1/current.json', key: weatherKey, q: `${sp.city}, SP, Brazil`, lang: 'pt', aqi: 'no',
            });
            const shared = await consume(sameCity.credential);
            assert.equal(shared.source, 'CACHE');
            assert.deepEqual(shared.weather, result.weather);
            assert.equal(upstream.requests.length, 1);
            const distinct = await consume(otherCity.credential);
            assert.equal(distinct.locationKey, 'PR:4106902');
            assert.equal(distinct.source, 'PROVIDER');
            assert.equal(upstream.requests.length, 2);
            const configuration = await client.getDisplayConfiguration(first.credential);
            await configureLocation(first.display.id, pr, configuration.configurationRevision);
            const moved = await consume(first.credential);
            assert.equal(moved.locationKey, distinct.locationKey);
            assert.equal(moved.source, 'CACHE');
            assert.deepEqual(moved.weather, distinct.weather);
            assert.equal(upstream.requests.length, 2);

            const stored = { ...shared, displayId: sameCity.display.id, lastSuccessfulAt: shared.serverTime,
              lastAttemptAt: shared.serverTime, lastAttemptSucceeded: true };
            const observed = Date.parse(shared.weather.observedAt);
            assert.equal(displayWeather.resolveStoredWeather(stored, sameCity.display.id, shared.locationKey, observed).state, 'CACHED');
            assert.equal(displayWeather.resolveStoredWeather(stored, sameCity.display.id, distinct.locationKey, observed).state, 'UNAVAILABLE');
            const expired = displayWeather.resolveStoredWeather(stored, sameCity.display.id, shared.locationKey, observed + 7_200_001);
            assert.equal(expired.state, 'STALE_HIDDEN');
            assert.equal(expired.weather, null);
          });

          await t.test('falls back only within the configured cache window, then reports failure and recovers', async subtest => {
            const tv = await link('TV com contingência', sp);
            const initial = await consume(tv.credential);
            const fetchedAt = Date.parse(initial.weather.fetchedAt);
            let now = fetchedAt + 900_000;
            const clock = subtest.mock.method(Date, 'now', () => now);
            const calls = upstream.requests.length;
            upstream.setResponse(() => ({ status: 429, body: { error: { code: 2007, message: 'upstream-private-detail' } } }));
            try {
              assert.equal((await consume(tv.credential)).source, 'CACHE');
              assert.equal(upstream.requests.length, calls);
              now++;
              const stale = await consume(tv.credential);
              assert.equal(stale.source, 'STALE_CACHE');
              assert.deepEqual(stale.weather, initial.weather);
              assert.equal(upstream.requests.length, calls + 1);
              now = fetchedAt + 7_200_000;
              assert.equal((await consume(tv.credential)).source, 'STALE_CACHE');
              now++;
              assert.equal((await weather(tv.credential.deviceToken, 503)).code, 'weather_provider_rate_limited');
              upstream.setResponse(query => observation(query, 28));
              const recovered = await consume(tv.credential);
              assert.equal(recovered.source, 'PROVIDER');
              assert.equal(recovered.weather.temperatureC, 28);
            } finally {
              clock.mock.restore();
              upstream.setResponse(observation);
            }
          });

          await t.test('normalizes provider rejection, broken payload, network failure and actual HTTP timeout', async () => {
            const tv = await link('TV para falhas do provedor', { city: 'Cidade sintética C', state: 'RS', cityCode: 4314902 });
            const cases = [
              [{ status: 401, body: { error: { code: 2006, message: 'upstream-private-detail' } } }, 503, 'weather_api_key_invalid'],
              [{ status: 400, body: { error: { code: 1006, message: 'upstream-private-detail' } } }, 502, 'weather_location_not_found'],
              [{ status: 503, body: { message: 'upstream-private-detail' } }, 502, 'weather_provider_request_failed'],
              [{ status: 200, body: { location: {}, current: {} } }, 502, 'weather_provider_invalid_response'],
              ['disconnect', 503, 'weather_provider_unavailable'],
              ['wait', 504, 'weather_provider_timeout'],
            ];
            try {
              for (const [reply, status, code] of cases) {
                upstream.setResponse(() => reply);
                assert.equal((await weather(tv.credential.deviceToken, status)).code, code);
              }
            } finally {
              upstream.setResponse(observation);
            }
            assert.equal((await consume(tv.credential)).source, 'PROVIDER');
          });

          await t.test('revoked TVs cannot read a warm cache or hit the provider', async () => {
            const tv = await link('TV desvinculada', pr);
            assert.equal((await consume(tv.credential)).source, 'CACHE');
            const calls = upstream.requests.length;
            await admin('post', `/${tv.display.id}/unlink`, { expectedCredentialVersion: 1 });
            assert.equal((await weather(tv.credential.deviceToken, 401)).code, 'display_credential_invalid');
            await assert.rejects(client.getDisplayWeather(tv.credential), { status: 401, code: 'display_credential_invalid' });
            assert.equal(upstream.requests.length, calls);
          });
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
