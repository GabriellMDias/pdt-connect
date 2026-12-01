const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { DatabaseSync } = require('node:sqlite');
const { loadSource } = require('../../../scripts/documentation/runtime.cjs');
const { sqliteAdapter } = require('../../../scripts/testing/sqlite.cjs');

const mobileRequire = createRequire(require.resolve('../package.json'));

function openTransmissionClient({ filename, apiUrl, token }) {
  const sqlite = new DatabaseSync(filename);
  const database = sqliteAdapter(sqlite);
  const requests = [];
  const cache = new Map();
  let requestWithDeviceToken;
  const options = {
    aliases: { '@/': 'apps/mobile' },
    mocks: {
      'expo-sqlite': {
        async openDatabaseAsync(name) {
          assert.equal(name, 'pdt-connect.db');
          return database;
        },
      },
      'react-native': { Platform: { OS: 'android' } },
      'expo-crypto': { randomUUID },
      'expo-network': { async getNetworkStateAsync() { return { isConnected: true }; } },
      axios: mobileRequire('axios'),
      // The repositories' barrel also loads the offline credential codecs.
      '@noble/ciphers/aes': mobileRequire('@noble/ciphers/aes'),
      '@noble/hashes/hkdf': mobileRequire('@noble/hashes/hkdf'),
      '@noble/hashes/hmac': mobileRequire('@noble/hashes/hmac'),
      '@noble/hashes/sha256': mobileRequire('@noble/hashes/sha256'),
      '@noble/hashes/utils': mobileRequire('@noble/hashes/utils'),
      bcryptjs: mobileRequire('bcryptjs'),
      '@/src/config/env': { ENV: { API_URL: apiUrl } },
      '@/src/features/device-auth/services/device-credential.service': {
        async ensureDeviceCredentialForSync() {},
        DeviceReauthorizationRequiredError: class extends Error {},
        DeviceBlockedError: class extends Error {},
        deviceRequest(config) {
          assert.equal(config.url, '/mobile/sync/outbox');
          requests.push(structuredClone(config.data));
          return requestWithDeviceToken(token, { ...config, proxy: false, maxRedirects: 0 });
        },
      },
    },
  };
  const load = (name) => loadSource(`apps/mobile/src/${name}.ts`, options, cache);
  const close = () => sqlite.close();
  try {
    ({ requestWithDeviceToken } = load('features/device-auth/api/device-auth-api'));
    return {
      outbox: load('database/repositories/sync-outbox.repository'),
      jobs: load('database/repositories/transmission-jobs.repository'),
      engine: load('features/transmission/engine/transmission-engine'),
      requests,
      database,
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}

module.exports = { openTransmissionClient };
