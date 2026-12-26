const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } = require('node:fs/promises');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { isDeepStrictEqual } = require('node:util');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { loadSource } = require('../../../scripts/documentation/runtime.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { raceReleaseWrites } = require('./support/release-concurrency.cjs');
const { MobileUpdatesService } = require('../src/mobile-updates/mobile-updates.service');
const { MobileUpdatesStorage } = require('../src/mobile-updates/mobile-updates.storage');

const root = '/api/mobile-updates/android';
const releases = root + '/releases';
const release = releases + '/{id}';
const adminDownload = release + '/download';
const latest = root + '/latest';
const latestDownload = latest + '/download';
const apkMime = 'application/vnd.android.package-archive';
const apkBytes = Buffer.from('PK synthetic Mobile APK');
const priorBytes = Buffer.from('PK another Mobile build');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Only the native boundaries are simulated. The Mobile code downloads from this
// test's server and reads the response bytes back through the Expo File API.
function loadAndroidUpdater(apiUrl) {
  const mobileRequire = createRequire(path.resolve(__dirname, '../../mobile/package.json'));
  const cache = new Map();
  const androidCalls = [];
  const contentUri = 'content://mobile.test/update.apk';
  class File {
    constructor(uri) { this.uri = uri; }
    get exists() { return cache.has(this.uri); }
    get size() { return cache.get(this.uri)?.length ?? 0; }
    open() {
      const bytes = cache.get(this.uri);
      let offset = 0;
      return {
        readBytes(length) {
          const chunk = bytes.subarray(offset, offset + length);
          offset += chunk.length;
          return chunk;
        },
        close() {},
      };
    }
  }
  const updater = loadSource('apps/mobile/src/features/app-update/services/app-update-service.ts', {
    mocks: {
      '@/src/config/env': { ENV: { API_URL: apiUrl } },
      '@noble/hashes/sha256': mobileRequire('@noble/hashes/sha256'),
      '@noble/hashes/utils': mobileRequire('@noble/hashes/utils'),
      'react-native': { Platform: { OS: 'android' } },
      'expo-application': {},
      'expo-constants': {},
      'expo-web-browser': {},
      'expo-file-system': { File },
      'expo-file-system/legacy': {
        cacheDirectory: 'file:///mobile-cache/',
        async makeDirectoryAsync() {},
        createDownloadResumable(url, uri) {
          assert.equal(url, new URL(latestDownload, apiUrl).href);
          return {
            async downloadAsync() {
              const response = await fetch(url, { redirect: 'error' });
              cache.set(uri, new Uint8Array(await response.arrayBuffer()));
              return { uri, status: response.status };
            },
          };
        },
        async deleteAsync(uri) { cache.delete(uri); },
        async getContentUriAsync(uri) { androidCalls.push(uri); return contentUri; },
      },
      'expo-intent-launcher': {
        async startActivityAsync(action, { data, type, flags }) {
          androidCalls.push({ action, data, type, flags });
        },
      },
    },
  });
  return { updater, cache, androidCalls, contentUri };
}

async function seed(prisma) {
  const result = await seedUsers(prisma, ['reader', 'publisher', 'downloader', 'display', 'denied']);
  for (const [role, code] of [
    ['reader', 'mobile-releases:consultar'],
    ['publisher', 'mobile-releases:publicar'],
    ['downloader', 'mobile-releases:baixar'],
    ['display', 'display-releases:publicar'],
  ]) {
    const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
    await prisma.userPermission.create({ data: { userId: result.users[role].id, permissionId: permission.id } });
  }
  return result;
}

function parseBytes(response, callback) {
  const chunks = [];
  response.on('data', chunk => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
  response.on('error', callback);
}

test('PDT Mobile release contracts preserve channel selection, permissions and actual APK delivery', { timeout: 180000 }, async t => {
  const tempParent = await realpath(tmpdir());
  const prefix = 'pdt-mobile-release-http-';
  const fixture = await createPostgresFixture();
  let storageRoot;
  try {
    await fixture.migrate();
    storageRoot = await mkdtemp(path.join(tempParent, prefix));
    await withEnvironment({
      ...fixtureEnvironment(fixture),
      PDT_STORAGE_PATH: storageRoot,
      MOBILE_RELEASE_APK_MAX_BYTES: '128',
    }, async () => {
      // The upload limit is captured when the controller is imported.
      const { MobileUpdatesAdminController } = require('../src/mobile-updates/mobile-updates-admin.controller');
      const { MobileUpdatesPublicController } = require('../src/mobile-updates/mobile-updates-public.controller');
      const { mobileReleaseOpenApi } = require('../scripts/mobile-release-openapi.cjs');
      const system = await createAuthenticatedApplication({
        controllers: [MobileUpdatesPublicController, MobileUpdatesAdminController],
        providers: [MobileUpdatesService, MobileUpdatesStorage],
        seed,
      });
      try {
        await system.app.listen(0, '127.0.0.1');
        const http = request(system.app.getHttpServer());
        const apiUrl = (await system.app.getUrl()) + '/api';
        const client = loadSource('apps/mobile/src/features/app-update/services/app-update-api.ts', {
          mocks: { '@/src/config/env': { ENV: { API_URL: apiUrl } } },
        });
        const validate = responseContract(await mobileReleaseOpenApi());
        const { prisma } = system;
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          tokens[role] = (await http.post('/api/auth/login')
            .send({ email: user.email, password: system.password }).expect(201)).body.accessToken;
        }
        const operation = (method, route, { id, role } = {}) => {
          const call = http[method](route.replace('{id}', String(id)));
          return role ? call.auth(tokens[role], { type: 'bearer' }) : call;
        };
        const json = async (method, route, status, { id, role, body } = {}) => {
          const call = operation(method, route, { id, role });
          if (body !== undefined) call.send(body);
          const response = await call.expect(status);
          validate(method, route, response);
          return response.body;
        };
        const upload = async (build, { status = 201, fields = {}, bytes = apkBytes, filename = 'synthetic.apk' } = {}) => {
          const call = operation('post', releases, { role: 'publisher' });
          for (const [key, value] of Object.entries({ versionName: '1.2.0', buildNumber: String(build), ...fields })) call.field(key, value);
          const response = await call.attach('file', bytes, { filename, contentType: apkMime }).expect(status);
          validate('post', releases, response);
          return response.body;
        };
        const patch = (id, body, status = 200) => json('patch', release, status, { id, body, role: 'publisher' });
        const download = (route, options) => operation('get', route, options).buffer(true).parse(parseBytes);
        const files = async subdir => {
          try { return (await readdir(path.join(storageRoot, 'uploads/mobile-updates', subdir))).sort(); }
          catch (error) { if (error.code === 'ENOENT') return []; throw error; }
        };
        const display = await prisma.mobileAppRelease.create({ data: {
          product: 'PDT_DISPLAY', platform: 'ANDROID', versionName: '1.2.0', buildNumber: 20,
          storagePath: 'display-updates/android/synthetic.apk', downloadFilename: 'synthetic.apk',
          originalFilename: 'synthetic.apk', mimeType: apkMime, fileSizeBytes: BigInt(apkBytes.length),
          sha256: sha256(apkBytes), isPublished: true, isLatest: true, publishedAt: new Date(),
        } });

        await t.test('admin routes enforce JWT and the distinct Mobile operator grants', async () => {
          for (const [method, route] of [['get', releases], ['post', releases], ['patch', release], ['get', adminDownload]]) {
            await json(method, route, 401, { id: 0 });
            for (const role of ['denied', 'display']) await json(method, route, 403, { id: 0, role });
          }
          for (const role of ['reader', 'downloader']) {
            assert.deepEqual(await json('get', releases, 200, { role }), []);
            await json('post', releases, 403, { role });
            await json('patch', release, 403, { id: display.id, role });
          }
          await patch(display.id, { isPublished: false }, 404);
          await json('get', adminDownload, 404, { id: display.id, role: 'reader' });
          await json('get', adminDownload, 400, { id: 'invalid', role: 'reader' });
          await json('get', latest, 404);
          await json('get', latestDownload, 404);
          assert.equal(await client.fetchLatestAndroidReleaseMetadata(), null);
          assert.deepEqual(await files('tmp'), []);
        });

        let high, low;
        await t.test('upload accepts a draft matching the Display build and checks bytes and uniqueness in Mobile', async () => {
          high = await upload(20, { fields: { changelog: '  Synthetic draft  ', publishNow: 'unknown' } });
          assert.equal(high.buildNumber, high.versionCode);
          assert.equal(high.product, 'pdt-mobile');
          assert.equal(high.isPublished, false);
          assert.equal(high.isLatest, false);
          assert.equal(high.publishedAt, null);
          assert.equal(high.changelog, 'Synthetic draft');
          assert.equal(high.sha256, sha256(apkBytes));
          assert.equal(high.fileSizeBytes, apkBytes.length);
          assert.equal(high.createdByUserId, system.users.publisher.id);
          assert.equal(new URL(high.downloadUrl).pathname, adminDownload.replace('{id}', high.id));
          assert.equal(new URL(high.latestDownloadUrl).pathname, latestDownload);
          assert.equal('storagePath' in high, false);
          assert.deepEqual((await json('get', releases, 200, { role: 'reader' })).map(row => row.id), [high.id]);
          assert.deepEqual((await download(adminDownload, { id: high.id, role: 'downloader' }).expect(200)).body, apkBytes);
          await json('get', latest, 404);

          const before = await files('android');
          await upload(20, { status: 409 });
          await upload(21, { bytes: Buffer.from('invalid bytes'), status: 400 });
          await upload(21, { filename: 'synthetic.txt', status: 400 });
          await upload(21, { bytes: Buffer.alloc(256), status: 413 });
          assert.deepEqual(await files('android'), before);
          assert.deepEqual(await files('tmp'), []);
        });

        await t.test('Mobile selection prioritizes the published highlight and then publication date over build', async () => {
          await patch(high.id, { isPublished: true, isLatest: true });
          low = await upload(10, { fields: { required: 'sim', publishNow: 'true' }, bytes: priorBytes });
          assert.equal(low.isRequired, true);
          assert.equal(low.isLatest, true);
          const list = await json('get', releases, 200, { role: 'reader' });
          assert.deepEqual(list.map(row => [row.id, row.isLatest]), [[high.id, false], [low.id, true]]);
          // Dates make the fallback deterministic even if the runner is slow or fast.
          for (const [id, day] of [[high.id, 1], [low.id, 2]]) {
            await prisma.mobileAppRelease.update({ where: { id }, data: { publishedAt: new Date(Date.UTC(2026, 0, day)) } });
          }
          await patch(high.id, { isLatest: true });
          assert.equal((await json('get', latest, 200)).buildNumber, 20);
          await patch(high.id, { isLatest: false, changelog: null, isRequired: 'unknown' });
          assert.equal((await prisma.mobileAppRelease.count({ where: { product: 'PDT_MOBILE', isLatest: true } })), 0);
          const metadata = await client.fetchLatestAndroidReleaseMetadata();
          assert.equal(metadata.buildNumber, 10);
          assert.equal(metadata.required, true);
          assert.equal(metadata.sha256, sha256(priorBytes));
          assert.equal(new URL(metadata.downloadUrl).pathname, latestDownload);
          assert.equal((await prisma.mobileAppRelease.findUniqueOrThrow({ where: { id: high.id } })).changelog, null);
          await patch('invalid', {}, 400);
          await patch(low.id, { changelog: 123 }, 400);
        });

        await t.test('both downloads serve bytes, ranges and weak revalidation', async () => {
          const latestRequest = () => download(latestDownload);
          const adminRequest = () => download(adminDownload, { id: low.id, role: 'reader' });
          for (const get of [latestRequest, adminRequest]) {
            const full = await get().expect(200).expect('Content-Type', apkMime)
              .expect('Content-Length', String(priorBytes.length));
            assert.deepEqual(full.body, priorBytes);
            assert.match(full.headers['content-disposition'], /pdt-mobile-1\.2\.0\+10\.apk/);
            assert.match(full.headers.etag, /^W\//);
            const partial = await get().set('Range', 'bytes=0-1').expect(206)
              .expect('Content-Range', 'bytes 0-1/' + priorBytes.length);
            assert.deepEqual(partial.body, priorBytes.subarray(0, 2));
            await get().set('If-None-Match', full.headers.etag).expect(304);
            await get().set('Range', 'bytes=999-').expect(416);
          }
        });

        await t.test('Mobile checks the advertised APK before every install, even after latest changes', async () => {
          const { updater, cache, androidCalls, contentUri } = loadAndroidUpdater(apiUrl);
          const onVerified = apk => androidCalls.push({ verified: apk.fileUri });
          const advertised = await json('get', latest, 200);
          const oldMetadata = await client.fetchLatestAndroidReleaseMetadata();
          assert.equal(oldMetadata.buildNumber, 10);
          assert.equal(oldMetadata.sha256, advertised.sha256);
          assert.equal(oldMetadata.fileSizeBytes, apkBytes.length); // Same size, different SHA-256.
          const unpublished = await patch(low.id, { isPublished: 'off', isLatest: true, isRequired: null });
          assert.equal(unpublished.isLatest, false);
          assert.equal(unpublished.publishedAt, null);
          assert.equal(unpublished.isRequired, true);
          const changed = await updater.downloadAndroidApk({ metadata: oldMetadata });
          assert.deepEqual(Buffer.from(cache.get(changed.fileUri)), apkBytes);
          await assert.rejects(updater.launchAndroidApkInstaller(changed, { onVerified }), /difere da versão anunciada/);
          assert.equal(cache.size, 0);
          assert.deepEqual(androidCalls, []);

          assert.equal((await json('get', latest, 200)).buildNumber, 20);
          const metadata = await client.fetchLatestAndroidReleaseMetadata();
          assert.equal(metadata.buildNumber, 20);
          const current = await updater.downloadAndroidApk({ metadata });
          assert.deepEqual(androidCalls, []);
          await updater.launchAndroidApkInstaller(current, { onVerified });
          const allowed = [
            { verified: current.fileUri },
            current.fileUri,
            { action: 'android.intent.action.INSTALL_PACKAGE', data: contentUri, type: apkMime, flags: 0x10000001 },
          ];
          assert.deepEqual(androidCalls, allowed);

          cache.get(current.fileUri)[apkBytes.length - 1] ^= 1;
          await assert.rejects(updater.launchAndroidApkInstaller(current, { onVerified }), /difere da versão anunciada/);
          assert.equal(cache.size, 0);
          assert.deepEqual(androidCalls, allowed);

          await patch(high.id, { isPublished: false });
          await json('get', latest, 404);
          await json('get', latestDownload, 404);
          await assert.rejects(updater.downloadAndroidApk({ metadata }), /não entregou a APK completa/);
          assert.equal(cache.size, 0);
          assert.deepEqual(androidCalls, allowed);
          assert.deepEqual(await prisma.mobileAppRelease.findUniqueOrThrow({ where: { id: display.id } }), display);
        });

        await t.test('a failed database write removes the moved file and rolls back highlight changes', async () => {
          await patch(high.id, { isPublished: true, isLatest: true });
          const before = await files('android');
          await fixture.client.query('ALTER TABLE "MobileAppRelease" ADD CONSTRAINT "test_reject_build_30" CHECK ("buildNumber" <> 30)');
          try {
            await upload(30, { status: 500, fields: { publishNow: 'true' } });
            assert.equal(await prisma.mobileAppRelease.count({ where: { buildNumber: 30 } }), 0);
            assert.equal((await prisma.mobileAppRelease.findUniqueOrThrow({ where: { id: high.id } })).isLatest, true);
            assert.deepEqual(await files('android'), before);
            assert.deepEqual(await files('tmp'), []);
          } finally {
            await fixture.client.query('ALTER TABLE "MobileAppRelease" DROP CONSTRAINT "test_reject_build_30"');
          }
          await upload(30);
        });

        const publish = (build, bytes, status = 201) => upload(build, { bytes, status, fields: { publishNow: 'true' } });
        const assertPublication = async (current, bytes) => {
          const rows = await prisma.mobileAppRelease.findMany({ where: { product: 'PDT_MOBILE', platform: 'ANDROID' } });
          assert.deepEqual(rows.filter(row => row.isLatest).map(row => row.id), [current.id]);
          assert.deepEqual(await files('android'), rows.map(row => path.basename(row.storagePath)).sort());
          assert.deepEqual(await files('tmp'), []);
          const metadata = await json('get', latest, 200);
          assert.equal(metadata.buildNumber, current.buildNumber);
          assert.equal(metadata.sha256, sha256(bytes));
          assert.deepEqual((await download(latestDownload).expect(200)).body, bytes);
          assert.deepEqual(await prisma.mobileAppRelease.findUniqueOrThrow({ where: { id: display.id } }), display);
        };

        await t.test('concurrent publications keep both APKs and highlight only the second, even for a lower Mobile build', async () => {
          const [first, second] = await raceReleaseWrites(fixture.client,
            () => publish(32, apkBytes),
            () => publish(31, priorBytes),
          );
          assert.equal(first.isPublished, true);
          assert.equal(second.buildNumber, 31);
          await assertPublication(second, priorBytes);
          assert.deepEqual((await download(adminDownload, { id: first.id, role: 'reader' }).expect(200)).body, apkBytes);
        });

        await t.test('a concurrent duplicate build returns 409 and cannot overwrite or remove the winning APK', async subtest => {
          // Identical build, version and millisecond must still produce independent storage paths.
          const now = Date.now();
          subtest.mock.method(Date, 'now', () => now);
          const [winner] = await raceReleaseWrites(fixture.client,
            () => publish(33, apkBytes),
            () => publish(33, priorBytes, 409),
          );
          assert.equal(await prisma.mobileAppRelease.count({ where: { product: 'PDT_MOBILE', buildNumber: 33 } }), 1);
          await assertPublication(winner, apkBytes);
        });

        await t.test('concurrent partial edits preserve fields committed by the preceding writer', async () => {
          const [required, edited] = await raceReleaseWrites(fixture.client,
            () => patch(high.id, { isRequired: true }),
            () => patch(high.id, { changelog: 'Updated during publication' }),
          );
          assert.equal(required.isRequired, true);
          assert.equal(edited.isRequired, true);
          const saved = await prisma.mobileAppRelease.findUniqueOrThrow({ where: { id: high.id } });
          assert.equal(saved.isRequired, true);
          assert.equal(saved.changelog, 'Updated during publication');
          assert.equal(saved.isLatest, false);
        });

        await t.test('loss of the commit acknowledgement does not delete an accepted APK', async () => {
          const transaction = prisma.$transaction;
          prisma.$transaction = async (...args) => {
            await transaction.apply(prisma, args);
            throw new Error('synthetic acknowledgement loss');
          };
          try {
            await publish(34, priorBytes, 500);
          } finally {
            prisma.$transaction = transaction;
          }
          const saved = await prisma.mobileAppRelease.findFirstOrThrow({
            where: { product: 'PDT_MOBILE', buildNumber: 34 },
          });
          await publish(34, apkBytes, 409);
          await assertPublication(saved, priorBytes);
        });

        await t.test('DTO rejection removes only its own temporary upload before responding', async () => {
          const before = await files('android');
          const otherUpload = path.join(storageRoot, 'uploads/mobile-updates/tmp/in-progress.apk');
          await writeFile(otherUpload, priorBytes);
          const error = await upload(40, { status: 400, fields: { versionName: 'invalid' } });
          assert.match(error.message.join(' '), /versionName/);
          assert.deepEqual(await files('tmp'), ['in-progress.apk']);
          assert.deepEqual(await readFile(otherUpload), priorBytes);
          assert.deepEqual(await files('android'), before);
          assert.equal(await prisma.mobileAppRelease.count({ where: { buildNumber: 40 } }), 0);
        });

        await t.test('a storage cleanup failure preserves the validation response', async subtest => {
          const storage = system.app.get(MobileUpdatesStorage);
          const cleanup = subtest.mock.method(storage, 'deleteTempUpload', async () => {
            throw new Error('synthetic cleanup failure');
          });
          const error = await upload(41, { status: 400, fields: { versionName: 'invalid' } });
          assert.equal(cleanup.mock.callCount(), 1);
          assert.match(error.message.join(' '), /versionName/);
          assert.equal(await prisma.mobileAppRelease.count({ where: { buildNumber: 41 } }), 0);
        });

        await t.test('read-only Android audit distinguishes committed releases from interrupted uploads', async () => {
          const uploads = path.join(storageRoot, 'uploads');
          const storage = system.app.get(MobileUpdatesStorage);
          const records = () => prisma.mobileAppRelease.findMany({ orderBy: { id: 'asc' } });
          const before = await records();
          const mobile = before.filter(row => row.product === 'PDT_MOBILE');
          assert.ok(mobile.some(row => row.buildNumber === 34)); // Committed despite the lost response.

          // Leave the prior synthetic temporary uploads in place and stop another after rename, before INSERT.
          const pending = await files('tmp');
          assert.ok(pending.includes('in-progress.apk'));
          const staged = path.join(storage.getTempUploadsDir(), 'interrupted.apk');
          await writeFile(staged, apkBytes);
          const moved = await storage.finalizeAndroidUpload({
            file: { path: staged, originalname: 'interrupted.apk', mimetype: apkMime, size: apkBytes.length },
            versionName: '1.3.0', buildNumber: 42,
          });
          const displayPath = path.join(uploads, display.storagePath);
          await mkdir(path.dirname(displayPath), { recursive: true });
          const inventory = async () => {
            const result = new Map();
            for (const entry of await readdir(uploads, { recursive: true, withFileTypes: true })) {
              const file = path.join(entry.parentPath, entry.name);
              result.set(file, entry.isFile() ? await readFile(file) : null);
            }
            return result;
          };
          const runAudit = (env, directory) => spawnSync(process.execPath, [
            '-r', 'ts-node/register/transpile-only', 'src/mobile-updates/android-release-audit-cli.ts',
            '--uploads', directory,
          ], { cwd: path.resolve(__dirname, '..'), encoding: 'utf8', timeout: 30000, env });
          const auditEnv = { RELEASE_AUDIT_DATABASE_URL: fixture.catalogUrl };
          const ambient = runAudit({ DATABASE_URL: fixture.catalogUrl }, uploads);
          assert.equal(ambient.status, 1);
          assert.equal(ambient.stdout.length, 0);
          assert.ok(ambient.stderr.startsWith('Defina RELEASE_AUDIT_DATABASE_URL'));
          const absent = runAudit(auditEnv, path.join(storageRoot, 'absent'));
          assert.equal(absent.status, 1);
          assert.equal(absent.stdout.length, 0);
          assert.ok(absent.stderr.startsWith('Conferência incompleta.'));
          assert.ok(!absent.stderr.includes(storageRoot) && !absent.stderr.includes(fixture.catalogUrl));

          const audit = async (status, expected) => {
            const bytes = await inventory();
            const result = runAudit(auditEnv, uploads);
            assert.equal(result.status, status);
            // Never include subprocess output or credentials in assertion failures.
            assert.equal(result.stderr.length, 0);
            let report;
            try { report = JSON.parse(result.stdout); }
            catch { assert.fail('Expected a single JSON audit report'); }
            assert.ok(isDeepStrictEqual(report, expected), 'Expected only counts and issue IDs/reasons');
            assert.ok(isDeepStrictEqual(await records(), before), 'Audit changed release records');
            assert.ok(isDeepStrictEqual(await inventory(), bytes), 'Audit changed stored files');
          };
          const clean = count => ({ records: count, verified: count, unreferenced: 0, temporary: 0, issues: [] });
          await audit(2, {
            PDT_MOBILE: { ...clean(mobile.length), unreferenced: 1, temporary: pending.length },
            PDT_DISPLAY: { ...clean(1), verified: 0, issues: [{ id: display.id, reason: 'missing' }] },
          });

          // Only the test fixture performs repairs. Recheck both channels with the same read-only role.
          for (const name of pending) await rm(path.join(storage.getTempUploadsDir(), name));
          await rm(moved.absolutePath);
          await writeFile(displayPath, apkBytes, { flag: 'wx' });
          await audit(0, { PDT_MOBILE: clean(mobile.length), PDT_DISPLAY: clean(1) });
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    try { await fixture.close(); }
    finally {
      if (storageRoot) {
        const resolved = await realpath(storageRoot);
        assert.equal(path.dirname(resolved), tempParent);
        assert.ok(path.basename(resolved).startsWith(prefix));
        await rm(resolved, { recursive: true, force: true });
      }
    }
  }
});
