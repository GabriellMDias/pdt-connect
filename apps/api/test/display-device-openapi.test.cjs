const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { displayDeviceOpenApi } = require('../scripts/display-device-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('Display device contracts export without connections and distinguish pending from linked delivery', async () => {
  const [first, second] = await withoutConnections(async () => [await displayDeviceOpenApi(), await displayDeviceOpenApi()]);
  assert.deepEqual(first, second);
  assert.equal(Object.keys(first.paths).length, 8);
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const compile = (schema) => ajv.compile({ ...schema, components: first.components });
  for (const operation of Object.values(first.paths).flatMap(Object.values)) {
    assert.ok(operation.summary);
    for (const [status, response] of Object.entries(operation.responses)) {
      const contents = Object.entries(response.content ?? {});
      if (!contents.length) assert.ok(['304', '416'].includes(status));
      for (const [mime, content] of contents) {
        if (mime === 'application/json') compile(content.schema);
        else assert.deepEqual(content.schema, { type: 'string', format: 'binary' });
      }
    }
    if (operation.requestBody) compile(operation.requestBody.content['application/json'].schema);
  }
  const initiation = first.paths['/api/displays/pairing-requests'].post;
  assert.ok(initiation.responses['201']);
  assert.ok(!initiation.security?.length);
  const status = first.paths['/api/displays/pairing-status'].get;
  assert.ok(status.parameters.some((parameter) => parameter.in === 'header' && parameter.name === 'X-Display-Pairing-Token' && parameter.required));
  const heartbeat = first.paths['/api/displays/heartbeat'].post;
  assert.ok(heartbeat.responses['200']);
  assert.ok(!heartbeat.responses['201']);
  assert.ok(heartbeat.security.some((security) => security.bearer));
  const configuration = first.paths['/api/displays/configuration'].get;
  assert.ok(configuration.security.some((security) => security.bearer));
  assert.ok(configuration.responses['200']);
  assert.ok(configuration.responses['401']);
  const validateConfiguration = compile(configuration.responses['200'].content['application/json'].schema);
  const snapshot = { displayId: '40000000-0000-4000-8000-000000000001', name: 'Synthetic TV',
    configurationRevision: 1, contentRevision: 1, serverTime: '2026-11-16T12:00:00.000Z', updatedAt: '2026-11-16T12:00:00.000Z',
    configuration: { storeId: null, store: null, locationState: null, locationCityCode: null, locationCityName: null,
      timeZone: null, listTransitionSeconds: 15, promoTransitionSeconds: 10, theme: 'DEFAULT', footerText: null,
      verticalLayout: false, showLogo: true, promotionalOnly: false, showNews: false } };
  assert.equal(validateConfiguration(snapshot), true);
  const configured = { ...snapshot, configuration: { ...snapshot.configuration, storeId: 901, store: { id: 901, name: 'Synthetic store' } } };
  assert.equal(validateConfiguration(configured), true);
  assert.equal(validateConfiguration({ ...configured, configuration: { ...configured.configuration, store: { id: 901 } } }), false);
  assert.equal(validateConfiguration({ ...snapshot, configuration: null }), false);
  assert.equal(validateConfiguration({ ...snapshot, configurationRevision: 0 }), false);
  assert.equal(validateConfiguration({ ...snapshot, configuration: { ...snapshot.configuration, showLogo: 'true' } }), false);
  assert.equal(validateConfiguration({ ...snapshot, configuration: { ...snapshot.configuration, theme: 'INVALID' } }), false);

  const weather = first.paths['/api/displays/weather'].get;
  assert.ok(weather.security.some((security) => security.bearer));
  assert.deepEqual(Object.keys(weather.responses), ['200', '400', '401', '502', '503', '504']);
  assert.deepEqual(weather.parameters, []);
  const validateWeather = compile(weather.responses['200'].content['application/json'].schema);
  const observation = { locationKey: 'SP:3550308', requestedLocation: { city: 'Cidade sintética', state: 'SP', cityCode: 3550308 },
    weather: { city: 'Cidade sintética', region: 'São Paulo', temperatureC: 24.5, condition: 'Nublado',
      conditionCode: 1006, isDay: true, observedAt: snapshot.serverTime, fetchedAt: snapshot.serverTime },
    source: 'PROVIDER', serverTime: snapshot.serverTime };
  for (const source of ['PROVIDER', 'CACHE', 'STALE_CACHE']) assert.equal(validateWeather({ ...observation, source }), true);
  assert.equal(validateWeather({ ...observation, source: 'UNAVAILABLE' }), false);
  assert.equal(validateWeather({ ...observation, requestedLocation: null }), false);
  assert.equal(validateWeather({ ...observation, weather: { ...observation.weather, conditionCode: 1006.5 } }), false);
  assert.equal(validateWeather({ ...observation, weather: { ...observation.weather, observedAt: 'ontem' } }), false);

  const manifest = first.paths['/api/displays/content/manifest'].get;
  assert.ok(manifest.security.some((security) => security.bearer));
  assert.deepEqual(manifest.parameters.filter((parameter) => parameter.in === 'query').map((parameter) => parameter.name).sort(), ['productsRevision', 'revision']);
  const validateManifest = compile(manifest.responses['200'].content['application/json'].schema);
  const full = { displayId: snapshot.displayId, revision: 1, timeZone: 'America/Sao_Paulo', serverTime: snapshot.serverTime,
    upToDate: false, productsRevision: null, productsAvailable: false, productsGeneratedAt: null, productListings: null, playlists: [] };
  assert.equal(validateManifest(full), true);
  assert.equal(validateManifest({ displayId: full.displayId, revision: 1, timeZone: full.timeZone, serverTime: full.serverTime,
    upToDate: true, productsRevision: null, productsAvailable: false }), true);
  assert.equal(validateManifest({ ...full, upToDate: 'true' }), false);
  const incomplete = { ...full };
  delete incomplete.playlists;
  assert.equal(validateManifest(incomplete), false);
  assert.equal(validateManifest({ ...full, productListings: [{}] }), false);
  const media = first.paths['/api/displays/content/media/{mediaId}'].get;
  assert.equal(media.responses['200'].headers['X-Content-SHA256'].schema.pattern, '^[a-f0-9]{64}$');
  assert.ok(media.responses['206'].content['image/png']);
  const image = first.paths['/api/displays/content/product-images/{listingId}/{productId}/{imageHash}'].get;
  assert.ok(image.parameters.some((parameter) => parameter.name === 'If-None-Match' && parameter.in === 'header'));
  assert.ok(image.responses['304']);
  assert.ok(!image.responses['304'].content);

  const validateHeartbeat = compile(heartbeat.requestBody.content['application/json'].schema);
  assert.equal(validateHeartbeat({}), true);
  assert.equal(validateHeartbeat({ application: { version: '2.8.0' }, storage: { totalBytes: 0 } }), true);
  assert.equal(validateHeartbeat({ storage: { totalBytes: -1 } }), false);
  assert.equal(validateHeartbeat({ player: {} }), false);
  assert.equal(validateHeartbeat({ player: { state: 'UNKNOWN_STATE' } }), false);
  assert.equal(validateHeartbeat({ player: { state: 'PLAYING', current: null } }), true);
  assert.equal(validateHeartbeat({ screen: { orientation: null }, application: { version: null },
    storage: { totalBytes: null }, lastError: null, player: null, weather: null, updater: null }), true);
  assert.equal(validateHeartbeat({ lastError: { code: 'synthetic' } }), false);
  assert.equal(validateHeartbeat({ content: { products: { configuredRevision: 'A'.repeat(64),
    storedListingCount: 0, productCount: 0, imageCount: 0, imageBytes: 0, pendingImageDownloads: 0, pendingImageBytes: 0 } } }), true);

  const validate = compile(status.responses['200'].content['application/json'].schema);
  const pending = { deviceId: '40000000-0000-4000-8000-000000000001',
    displayId: '40000000-0000-4000-8000-000000000001', deviceIdentifier: '40000000-0000-4000-8000-000000000002',
    status: 'PENDING', linked: false, expiresAt: null, serverTime: '2026-11-13T12:00:00.000Z' };
  assert.equal(validate(pending), true);
  assert.equal(validate({ ...pending, status: 'EXPIRED' }), true);
  assert.equal(validate({ ...pending, linked: true }), false);
  const linked = { ...pending, displayId: '40000000-0000-4000-8000-000000000003', status: 'LINKED',
    linked: true, name: 'Synthetic TV', linkedAt: null, deviceToken: 'synthetic-credential' };
  delete linked.expiresAt;
  assert.equal(validate(linked), true);
  assert.equal(validate({ ...linked, linked: false }), false);
  delete linked.deviceToken;
  assert.equal(validate(linked), false);
});
