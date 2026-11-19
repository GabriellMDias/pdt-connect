const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { mkdtemp, readdir, realpath, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { loadSource } = require('../../../scripts/documentation/runtime.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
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
        const client = loadSource('apps/mobile/src/features/app-update/services/app-update-api.ts', {
          mocks: { '@/src/config/env': { ENV: { API_URL: (await system.app.getUrl()) + '/api' } } },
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

        await t.test('both downloads serve bytes, ranges and weak revalidation, while latest resolves each request', async () => {
          const oldMetadata = await json('get', latest, 200);
          assert.equal(oldMetadata.buildNumber, 10);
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
          const unpublished = await patch(low.id, { isPublished: 'off', isLatest: true, isRequired: null });
          assert.equal(unpublished.isLatest, false);
          assert.equal(unpublished.publishedAt, null);
          assert.equal(unpublished.isRequired, true);
          const changed = await fetch(oldMetadata.downloadUrl);
          assert.equal(changed.status, 200);
          assert.deepEqual(Buffer.from(await changed.arrayBuffer()), apkBytes);
          assert.equal((await json('get', latest, 200)).buildNumber, 20);
          await patch(high.id, { isPublished: false });
          await json('get', latest, 404);
          await json('get', latestDownload, 404);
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

        await t.test('DTO rejection can leave a temporary upload without creating a release', async () => {
          const before = await files('android');
          await upload(40, { status: 400, fields: { versionName: 'invalid' } });
          assert.deepEqual(await files('android'), before);
          assert.equal(await prisma.mobileAppRelease.count({ where: { buildNumber: 40 } }), 0);
          assert.equal((await files('tmp')).length, 1);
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
