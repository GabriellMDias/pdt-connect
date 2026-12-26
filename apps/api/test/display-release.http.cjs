const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { mkdtemp, readdir, readFile, realpath, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { loadSource } = require('../../../scripts/documentation/runtime.cjs');
const { fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { createDisplayApplication } = require('./support/display-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { raceReleaseWrites } = require('./support/release-concurrency.cjs');
const { MobileUpdatesService } = require('../src/mobile-updates/mobile-updates.service');
const { MobileUpdatesStorage } = require('../src/mobile-updates/mobile-updates.storage');

const root = '/api/display-updates/android';
const routes = {
  releases: root + '/releases',
  release: root + '/releases/{id}',
  adminDownload: root + '/releases/{id}/download',
  latest: root + '/latest',
  latestDownload: root + '/latest/download',
  publicDownload: root + '/public/releases/{id}/download',
  device: '/api/displays/app-release',
};
const apkMime = 'application/vnd.android.package-archive';
// Deliberately minimal: the backend only checks the PK prefix, not Android signing.
const apkBytes = Buffer.from('PK synthetic APK bytes');
const updatedApkBytes = Buffer.from('PK synthetic replacement APK');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function parseBytes(response, callback) {
  const chunks = [];
  response.on('data', chunk => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
  response.on('error', callback);
}

async function seedReleaseUsers(prisma) {
  const seed = await seedUsers(prisma, ['reader', 'publisher', 'downloader', 'remover', 'linker', 'mobile', 'denied']);
  for (const [role, code] of [
    ['reader', 'display-releases:consultar'], ['publisher', 'display-releases:publicar'], ['downloader', 'display-releases:baixar'],
    ['remover', 'display-releases:excluir'], ['linker', 'displays:editar'], ['linker', 'displays:vincular'],
    ['mobile', 'mobile-releases:publicar'],
  ]) {
    const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
    await prisma.userPermission.create({ data: { userId: seed.users[role].id, permissionId: permission.id } });
  }
  return seed;
}

test('PDT Display release distribution preserves channel boundaries, storage and real TV metadata', { timeout: 180000 }, async t => {
  const tempParent = await realpath(tmpdir());
  const fixture = await createPostgresFixture();
  let storageRoot;
  try {
    await fixture.migrate();
    const prefix = path.join(tempParent, 'pdt-display-release-http-');
    storageRoot = await mkdtemp(prefix);
    await withEnvironment({ ...fixtureEnvironment(fixture), PDT_STORAGE_PATH: storageRoot,
      DISPLAY_AUTH_SECRET: 'synthetic-release-secret', DISPLAY_PAIRING_RATE_LIMIT: '1000',
      DISPLAY_RELEASE_APK_MAX_BYTES: '128' }, async () => {
      // Multer reads the configured limit when the controller module is loaded.
      const { DisplayUpdatesAdminController } = require('../src/mobile-updates/display-updates-admin.controller');
      const { DisplayUpdatesPublicController } = require('../src/mobile-updates/display-updates-public.controller');
      const { displayReleaseOpenApi } = require('../scripts/display-release-openapi.cjs');
      const system = await createDisplayApplication({
        seed: seedReleaseUsers,
        controllers: [DisplayUpdatesPublicController, DisplayUpdatesAdminController],
        providers: [MobileUpdatesService, MobileUpdatesStorage],
      });
      try {
        await system.app.listen(0, '127.0.0.1');
        const apiUrl = (await system.app.getUrl()) + '/api';
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await displayReleaseOpenApi());
        const storage = system.app.get(MobileUpdatesStorage);
        const readDir = async subdir => {
          try { return (await readdir(path.join(storageRoot, 'uploads/display-updates', subdir))).sort(); }
          catch (error) { if (error.code === 'ENOENT') return []; throw error; }
        };
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          tokens[role] = (await http.post('/api/auth/login').send({ email: user.email, password: system.password }).expect(201)).body.accessToken;
        }
        const operation = (method, route, { id, token } = {}) => {
          const call = http[method](route.replace('{id}', String(id)));
          return token ? call.auth(token, { type: 'bearer' }) : call;
        };
        const json = async (method, route, status, { id, token, body } = {}) => {
          const req = operation(method, route, { id, token });
          if (body !== undefined) req.send(body);
          const response = await req.expect(status);
          if (status === 204) assert.equal(response.text, '');
          else validate(method, route, response);
          return response.body;
        };
        const upload = async (build, { status = 201, fields = {}, bytes = apkBytes, filename = 'synthetic.apk', contentType = apkMime, attach = true } = {}) => {
          const req = operation('post', routes.releases, { token: tokens.publisher });
          for (const [key, value] of Object.entries({ versionName: '1.2.0', buildNumber: String(build), ...fields })) req.field(key, value);
          if (attach) req.attach('file', bytes, { filename, contentType });
          const response = await req.expect(status);
          validate('post', routes.releases, response);
          return response.body;
        };
        const patch = (id, body, status = 200) => json('patch', routes.release, status, { id, body, token: tokens.publisher });
        const remove = (id, status = 204) => json('delete', routes.release, status, { id, token: tokens.remover });
        const latest = (status = 200) => json('get', routes.latest, status);
        const { prisma } = system;
        const persisted = id => prisma.mobileAppRelease.findUnique({ where: { id } });
        const releases = () => prisma.mobileAppRelease.count({ where: { product: 'PDT_DISPLAY' } });
        const otherChannel = await prisma.mobileAppRelease.create({ data: {
          product: 'PDT_MOBILE', platform: 'ANDROID', versionName: '1.2.0', buildNumber: 10,
          storagePath: 'mobile-updates/android/synthetic.apk', downloadFilename: 'synthetic.apk', originalFilename: 'synthetic.apk',
          mimeType: apkMime, fileSizeBytes: BigInt(apkBytes.length), sha256: sha256(apkBytes),
          isPublished: true, isLatest: true, publishedAt: new Date(),
        } });

        await t.test('JWT and separate permissions protect each administrative operation and isolate Mobile', async () => {
          const cases = [
            ['get', routes.releases, tokens.remover], ['post', routes.releases, tokens.reader],
            ['patch', routes.release, tokens.reader], ['delete', routes.release, tokens.publisher],
            ['get', routes.adminDownload, tokens.remover],
          ];
          for (const [method, route, wrongPermission] of cases) {
            await json(method, route, 401, { id: otherChannel.id });
            await json(method, route, 403, { id: otherChannel.id, token: wrongPermission });
            await json(method, route, 403, { id: otherChannel.id, token: tokens.mobile });
          }
          await operation('post', routes.releases, { token: tokens.denied })
            .attach('file', apkBytes, { filename: 'denied.apk' }).expect(403);
          await json('get', routes.adminDownload, 404, { id: otherChannel.id, token: tokens.reader });
          await json('get', routes.publicDownload, 404, { id: otherChannel.id });
          await patch(otherChannel.id, {}, 404);
          await remove(otherChannel.id, 404);
          await latest(404);
          await json('get', routes.latestDownload, 404);
          assert.equal(await releases(), 0);
          assert.deepEqual(await readDir('tmp'), []);
          assert.deepEqual(await persisted(otherChannel.id), otherChannel);
        });

        let first, second, draft;
        await t.test('draft upload hashes and stores the bytes, and each read grant can download the draft', async () => {
          first = await upload(10, { fields: { publishNow: 'off', required: 'sim', changelog: '  Synthetic draft  ', sha256: 'forged' } });
          assert.equal(first.isPublished, false);
          assert.equal(first.isLatest, false);
          assert.equal(first.isRequired, true);
          assert.equal(first.publishedAt, null);
          assert.equal(first.changelog, 'Synthetic draft');
          assert.equal(first.createdByUserId, system.users.publisher.id);
          assert.equal(first.createdByUserName, system.users.publisher.name);
          assert.equal(first.fileSizeBytes, apkBytes.length);
          assert.equal(first.sha256, sha256(apkBytes));
          assert.equal(first.versionCode, 10);
          assert.ok(!Object.hasOwn(first, 'storagePath'));
          const stored = await persisted(first.id);
          assert.match(stored.storagePath, /^display-updates\/android\//);
          assert.deepEqual(await readFile(storage.resolveAbsolutePath(stored.storagePath)), apkBytes);
          assert.deepEqual(await readDir('tmp'), []);
          await json('get', routes.publicDownload, 404, { id: first.id });
          await latest(404);
          for (const token of [tokens.reader, tokens.publisher, tokens.downloader]) {
            const list = await json('get', routes.releases, 200, { token });
            assert.deepEqual(list, [first]);
            const reply = await operation('get', routes.adminDownload, { id: first.id, token }).buffer(true).parse(parseBytes)
              .expect(200).expect('Content-Type', apkMime).expect('Content-Length', String(apkBytes.length));
            assert.equal(reply.headers['content-disposition'], 'attachment; filename="pdt-display-1.2.0+10.apk"');
            assert.deepEqual(reply.body, apkBytes);
          }
        });

        await t.test('Multer, DTO and service rejections leave no temporary or published APK', async () => {
          const before = await readDir('android');
          await upload(10, { status: 409 });
          await upload(9, { status: 409 });
          await upload(11, { status: 400, attach: false });
          await upload(11, { status: 400, filename: 'synthetic.txt' });
          await upload(11, { status: 400, bytes: Buffer.alloc(0) });
          await upload(11, { status: 400, bytes: Buffer.from('bad header') });
          await upload(11, { status: 413, bytes: Buffer.concat([apkBytes, Buffer.alloc(128)]) });
          assert.deepEqual(await readDir('tmp'), []);
          await upload(11, { status: 400, fields: { versionName: 'invalid' } });
          assert.deepEqual(await readDir('tmp'), []);
          const error = await upload('1.5', { status: 400 });
          assert.match(error.message.join(' '), /buildNumber/);
          assert.deepEqual(await readDir('tmp'), []);
          assert.deepEqual(await readDir('android'), before);
          assert.equal(await releases(), 1);
        });

        await t.test('a database failure after moving an APK rolls back the current marker and removes the failed file', async () => {
          const published = await patch(first.id, { isPublished: true, isLatest: true });
          assert.equal(published.isLatest, true);
          const filesBefore = await readDir('android');
          const tempBefore = await readDir('tmp');
          await fixture.client.query('ALTER TABLE "MobileAppRelease" ADD CONSTRAINT synthetic_release_failure CHECK ("buildNumber" <> 11)');
          try {
            await upload(11, { status: 500, fields: { publishNow: 'on' } });
          } finally {
            await fixture.client.query('ALTER TABLE "MobileAppRelease" DROP CONSTRAINT synthetic_release_failure');
          }
          assert.equal(await releases(), 1);
          assert.equal((await persisted(first.id)).isLatest, true);
          assert.deepEqual(await readDir('android'), filesBefore);
          assert.deepEqual(await readDir('tmp'), tempBefore);
          assert.equal((await latest()).versionCode, 10);
        });

        await t.test('latest is the highest published build and a higher draft blocks an older promotion', async () => {
          second = await upload(11, { bytes: updatedApkBytes, contentType: 'application/zip', fields: { publishNow: 'on' } });
          assert.equal(second.isPublished, true);
          assert.equal(second.isLatest, true);
          assert.equal((await persisted(first.id)).isLatest, false);
          const published = await patch(second.id, { isPublished: 'sim', isLatest: false, isRequired: 'unknown', changelog: null });
          assert.equal(published.isPublished, true);
          assert.equal(published.isLatest, false);
          assert.equal(published.isRequired, false);
          assert.equal((await latest()).versionCode, 11);
          draft = await upload(12);
          assert.equal((await latest()).versionCode, 11);
          await patch(second.id, { isLatest: true }, 409);
          await json('get', routes.publicDownload, 404, { id: draft.id });
          assert.equal((await persisted(first.id)).isLatest, true);
          assert.deepEqual((await json('get', routes.releases, 200, { token: tokens.reader })).map(row => row.buildNumber), [12, 11, 10]);
        });

        await t.test('public downloads preserve attachments, byte ranges, cache policy and ETag revalidation', async () => {
          const cases = [
            [routes.latestDownload, undefined, 'public, max-age=60', 11, updatedApkBytes, 'application/zip'],
            [routes.publicDownload, first.id, 'public, max-age=31536000, immutable', 10, apkBytes, apkMime],
          ];
          for (const [route, id, cache, build, bytes, mimeType] of cases) {
            const req = () => operation('get', route, { id });
            const full = await req().buffer(true).parse(parseBytes).expect(200)
              .expect('Content-Type', mimeType).expect('Content-Length', String(bytes.length))
              .expect('Cache-Control', cache).expect('ETag', `"${sha256(bytes)}"`);
            assert.equal(full.headers['content-disposition'], `attachment; filename="pdt-display-1.2.0+${build}.apk"`);
            assert.deepEqual(full.body, bytes);
            const range = await req().set('Range', 'bytes=0-1').buffer(true).parse(parseBytes).expect(206)
              .expect('Content-Range', `bytes 0-1/${bytes.length}`).expect('Content-Length', '2');
            assert.deepEqual(range.body, bytes.subarray(0, 2));
            const cached = await req().set('If-None-Match', full.headers.etag).expect(304);
            assert.equal(cached.text, '');
            await req().set('Range', 'bytes=999-').expect(416);
          }
          const admin = () => operation('get', routes.adminDownload, { id: second.id, token: tokens.downloader });
          const adminRange = await admin().set('Range', 'bytes=0-1').buffer(true).parse(parseBytes).expect(206)
            .expect('Content-Type', apkMime).expect('Content-Range', `bytes 0-1/${updatedApkBytes.length}`);
          assert.deepEqual(adminRange.body, updatedApkBytes.subarray(0, 2));
          await admin().set('If-None-Match', adminRange.headers.etag).expect(304);
          await admin().set('Range', 'bytes=999-').expect(416);
          await json('get', routes.publicDownload, 400, { id: 'invalid' });
          const publicView = await latest();
          assert.equal(publicView.versionCode, 11);
          assert.equal(Object.hasOwn(publicView, 'serverTime'), false);
          const proxy = await http.get(routes.latest).set('Host', 'display.example.invalid').set('X-Forwarded-Proto', 'https').expect(200);
          validate('get', routes.latest, proxy);
          assert.equal(proxy.body.downloadUrl, `https://display.example.invalid${routes.publicDownload.replace('{id}', second.id)}`);
        });

        await t.test('a linked TV reads and accepts release metadata, verifies the APK, and loses authenticated access after unlink', async () => {
          await json('get', routes.device, 401);
          await json('get', routes.device, 401, { token: tokens.reader });
          const client = loadSource('apps/pdt-display/src/display/display-api.ts', { mocks: { '../config/env': { ENV: { API_URL: apiUrl } } } });
          const domain = loadSource('apps/pdt-display/src/update/display-update-domain.ts');
          const session = await client.requestPairing(randomUUID());
          const logical = (await http.post('/api/displays').auth(tokens.linker, { type: 'bearer' }).send({ name: 'Synthetic updater TV' }).expect(201)).body;
          await http.post(`/api/displays/${logical.id}/link`).auth(tokens.linker, { type: 'bearer' })
            .send({ code: session.pairingCode }).expect(200);
          const credential = await client.getPairingStatus(session);
          const reply = await client.getDisplayAppRelease(credential);
          validate('get', routes.device, { status: 200, body: reply });
          const metadata = domain.parseDisplayReleaseMetadata(reply, apiUrl);
          assert.ok(metadata);
          assert.equal(metadata.versionCode, 11);
          assert.equal(domain.hasDisplayUpdate({ versionName: '1.2.0', versionCode: 10 }, metadata), true);
          assert.equal(domain.hasDisplayUpdate({ versionName: '1.2.0', versionCode: 11 }, metadata), false);
          const artifact = await fetch(metadata.downloadUrl);
          assert.equal(artifact.status, 200);
          const bytes = Buffer.from(await artifact.arrayBuffer());
          assert.equal(domain.validateDownloadedArtifact({ actualBytes: bytes.length, actualSha256: sha256(bytes), metadata }), null);
          await http.post(`/api/displays/${logical.id}/unlink`).auth(tokens.linker, { type: 'bearer' })
            .send({ expectedCredentialVersion: 1 }).expect(200);
          await json('get', routes.device, 401, { token: credential.deviceToken });
          await assert.rejects(client.getDisplayAppRelease(credential), { status: 401, code: 'display_credential_invalid' });
          assert.equal((await latest()).versionCode, 11);
        });

        await t.test('deleting the current release removes the file and promotes the prior published build', async () => {
          await remove(draft.id);
          assert.equal((await patch(second.id, { isLatest: true })).isLatest, true);
          assert.equal((await persisted(first.id)).isLatest, false);
          const secondPath = storage.resolveAbsolutePath((await persisted(second.id)).storagePath);
          await remove(second.id);
          assert.equal(await persisted(second.id), null);
          await assert.rejects(readFile(secondPath), { code: 'ENOENT' });
          assert.equal((await persisted(first.id)).isLatest, true);
          assert.equal((await latest()).versionCode, 10);
          await json('get', routes.publicDownload, 404, { id: second.id });
          await remove(second.id, 404);
          await patch(first.id, { isPublished: false });
          await latest(404);
          await json('get', routes.publicDownload, 404, { id: first.id });
          assert.deepEqual(await persisted(otherChannel.id), otherChannel);
        });

        await t.test('a concurrent lower build is rejected after the higher Display build commits', async () => {
          await patch(first.id, { isPublished: true, isLatest: true });
          const filesBefore = await readDir('android');
          const fields = { publishNow: 'true' };
          const [higher] = await raceReleaseWrites(fixture.client,
            () => upload(14, { fields, bytes: updatedApkBytes }),
            () => upload(13, { fields, status: 409 }),
          );
          const list = await json('get', routes.releases, 200, { token: tokens.reader });
          assert.deepEqual(list.map(row => [row.buildNumber, row.isLatest]), [[14, true], [10, false]]);
          const stored = await persisted(higher.id);
          assert.deepEqual(await readDir('android'), [...filesBefore, path.basename(stored.storagePath)].sort());
          assert.deepEqual(await readDir('tmp'), []);
          assert.equal((await latest()).versionCode, 14);
          const download = await operation('get', routes.latestDownload).buffer(true).parse(parseBytes)
            .expect(200).expect('ETag', `"${sha256(updatedApkBytes)}"`);
          assert.deepEqual(download.body, updatedApkBytes);
          assert.deepEqual(await persisted(otherChannel.id), otherChannel);
        });

        await t.test('a queued edit sees a deleted Display release as missing and preserves the restored highlight', async () => {
          const previous = await latest();
          const [priorRelease] = await json('get', routes.releases, 200, { token: tokens.reader });
          assert.equal(priorRelease.buildNumber, previous.buildNumber);
          const filesBefore = await readDir('android');
          const current = await upload(15, { fields: { publishNow: 'true' } });
          assert.equal((await persisted(priorRelease.id)).isLatest, false);
          await raceReleaseWrites(fixture.client,
            () => remove(current.id),
            () => patch(current.id, { changelog: 'Concurrent edit' }, 404),
          );
          assert.equal(await persisted(current.id), null);
          assert.equal((await persisted(priorRelease.id)).isLatest, true);
          assert.deepEqual(await latest(), previous);
          assert.deepEqual(await readDir('android'), filesBefore);
          assert.deepEqual(await persisted(otherChannel.id), otherChannel);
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
        assert.ok(path.basename(resolved).startsWith('pdt-display-release-http-'));
        await rm(resolved, { recursive: true, force: true });
      }
    }
  }
});
