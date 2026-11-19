const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { mkdtemp, readdir, readFile, realpath, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { ConfigService } = require('@nestjs/config');
const { MulterModule } = require('@nestjs/platform-express');
const { displayMediaOpenApi } = require('../scripts/display-media-openapi.cjs');
const { createDisplayMediaMulterOptions } = require('../src/display-media/display-media.config');
const { DisplayMediaController } = require('../src/display-media/display-media.controller');
const { DisplayMediaService } = require('../src/display-media/display-media.service');
const { DisplayMediaStorage, FilesystemDisplayMediaStorage } = require('../src/display-media/display-media.storage');

const root = '/api/display-media';
const images = root + '/images';
const videos = root + '/videos';
const preview = root + '/{id}/content';
const playlists = root + '/playlists';
const playlist = playlists + '/{id}';
const items = playlist + '/items';
const item = items + '/{itemId}';
const order = items + '/order';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK1kAAAAASUVORK5CYII=', 'base64');
const mp4Header = Buffer.from('00000018667479706d703432000000006d70343269736f6d', 'hex');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function seed(prisma) {
  const seeded = await seedUsers(prisma, ['reader', 'editor']);
  for (const [role, code] of [['reader', 'display-media:consultar'], ['editor', 'display-media:gerenciar']]) {
    const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
    await prisma.userPermission.create({ data: { userId: seeded.users[role].id, permissionId: permission.id } });
  }
  return seeded;
}

function parseBytes(response, callback) {
  const chunks = [];
  response.on('data', chunk => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
  response.on('error', callback);
}

test('Display media and playlist catalog over real HTTP, PostgreSQL and files', { timeout: 180000 }, async t => {
  const parent = await realpath(tmpdir());
  const prefix = 'pdt-display-media-http-';
  const fixture = await createPostgresFixture();
  let storageRoot;
  try {
    await fixture.migrate();
    storageRoot = await mkdtemp(path.join(parent, prefix));
    await withEnvironment({
      ...fixtureEnvironment(fixture),
      PDT_STORAGE_PATH: storageRoot,
      DISPLAY_MEDIA_IMAGE_MAX_BYTES: '128',
      DISPLAY_MEDIA_VIDEO_MAX_BYTES: '256',
    }, async () => {
      const system = await createAuthenticatedApplication({
        imports: [MulterModule.register(createDisplayMediaMulterOptions(new ConfigService()))],
        controllers: [DisplayMediaController],
        providers: [DisplayMediaService, { provide: DisplayMediaStorage, useClass: FilesystemDisplayMediaStorage }],
        seed,
      });
      try {
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await displayMediaOpenApi());
        const { prisma } = system;
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          tokens[role] = (await http.post('/api/auth/login')
            .send({ email: user.email, password: system.password }).expect(201)).body.accessToken;
        }
        const operation = (method, route, { id, itemId, role } = {}) => {
          const req = http[method](route.replace('{id}', id ?? 'invalid').replace('{itemId}', itemId ?? 'invalid'));
          return role ? req.auth(tokens[role], { type: 'bearer' }) : req;
        };
        const json = async (method, route, status, options = {}) => {
          const req = operation(method, route, options);
          if (options.body !== undefined) req.send(options.body);
          if (options.query) req.query(options.query);
          const response = await req.expect(status);
          validate(method, route, response);
          return response.body;
        };
        const read = (route, options, status = 200) => json('get', route, status, { role: 'reader', ...options });
        const write = (method, route, status, options) => json(method, route, status, { role: 'editor', ...options });
        const upload = async (route, bytes, { status = 201, filename = 'synthetic.png', contentType = 'image/png' } = {}) => {
          const response = await operation('post', route, { role: 'editor' })
            .attach('file', bytes, { filename, contentType }).expect(status);
          validate('post', route, response);
          return response.body;
        };
        const binary = id => operation('get', preview, { id, role: 'reader' }).buffer(true).parse(parseBytes);
        const mediaPath = media => path.join(storageRoot, 'display-media', media.storageKey);
        const assertIncomingEmpty = async () => {
          const names = await readdir(path.join(storageRoot, 'display-media', 'incoming'));
          assert.deepEqual(names, []);
        };

        await t.test('each route requires its own read or management grant before the handler runs', async () => {
          for (const [method, route] of [
            ['get', root], ['get', preview], ['get', playlists], ['get', playlist],
            ['post', images], ['post', videos], ['post', playlists], ['patch', playlist], ['delete', playlist],
            ['post', items], ['delete', item], ['patch', order],
          ]) {
            await json(method, route, 401);
            await json(method, route, 403, { role: method === 'get' ? 'editor' : 'reader' });
          }
          assert.equal(await prisma.displayMedia.count(), 0);
          assert.equal(await prisma.displayMediaPlaylist.count(), 0);
        });

        let image, video;
        await t.test('multipart checks format and size and deduplicates the actual uploaded bytes', async () => {
          assert.equal((await write('post', images, 400)).code, 'display_media_file_required');
          assert.equal((await upload(images, mp4Header, { status: 400 })).code, 'display_media_invalid_signature');
          assert.equal((await upload(images, png, { filename: 'synthetic.jpg', status: 400 })).code, 'display_media_invalid_extension');
          assert.equal((await upload(images, png, { contentType: 'image/gif', status: 400 })).code, 'display_media_unsupported_mime_type');
          const tooLarge = Buffer.concat([png, Buffer.alloc(128)]);
          assert.equal((await upload(images, tooLarge, { status: 400 })).code, 'display_media_file_too_large');
          await upload(images, Buffer.alloc(257), { status: 413 });
          image = await upload(images, png);
          assert.match(image.storageKey, /^objects\/[a-f0-9]{2}\/[a-f0-9]{64}\.png$/);
          assert.equal(image.sha256, sha256(png));
          assert.equal(image.sizeBytes, String(png.length));
          assert.equal(image.widthPixels, null);
          assert.equal(image.heightPixels, null);
          assert.equal(image.durationSeconds, null);
          const retry = await upload(images, png, { filename: 'same-bytes.png' });
          assert.deepEqual(retry, image);
          video = await upload(videos, mp4Header, { filename: 'synthetic.mp4', contentType: 'video/mp4' });
          assert.equal(video.type, 'VIDEO');
          assert.equal(video.mimeType, 'video/mp4');
          assert.equal(await prisma.displayMedia.count(), 2);
          assert.deepEqual(await readFile(mediaPath(image)), png);
          assert.deepEqual(await readFile(mediaPath(video)), mp4Header);
          await assertIncomingEmpty();
        });

        await t.test('media paging and binary previews distinguish missing records from missing files', async () => {
          const page = await read(root, { query: { type: 'IMAGE', page: 1, pageSize: 1 } });
          assert.deepEqual(page, { items: [image], total: 1, page: 1, pageSize: 1 });
          await read(root, { query: { pageSize: 101 } }, 400);
          await read(root, { query: { type: 'UNKNOWN' } }, 400);
          assert.deepEqual((await read(root)).items.map(media => media.id).sort(), [image.id, video.id].sort());

          const full = await binary(image.id).expect(200).expect('Content-Type', 'image/png')
            .expect('Cache-Control', 'private, max-age=3600').expect('Content-Length', String(png.length));
          assert.deepEqual(full.body, png);
          assert.equal(full.headers['content-disposition'], "inline; filename*=UTF-8''synthetic.png");
          assert.match(full.headers.etag, /^W\//);
          const part = await binary(image.id).set('Range', 'bytes=0-2').expect(206)
            .expect('Content-Range', 'bytes 0-2/' + png.length);
          assert.deepEqual(part.body, png.subarray(0, 3));
          await binary(image.id).set('If-None-Match', full.headers.etag).expect(304);
          await binary(image.id).set('Range', 'bytes=999-').expect(416);
          await binary(video.id).expect(200).expect('Content-Type', 'video/mp4');
          await read(preview, { id: 'invalid' }, 400);
          assert.equal((await read(preview, { id: randomUUID() }, 404)).code, 'display_media_not_found');

          await rm(mediaPath(image));
          assert.equal((await read(preview, { id: image.id }, 404)).code, 'display_media_file_not_found');
          assert.equal((await read(root, { query: { type: 'IMAGE' } })).total, 1);
          assert.deepEqual(await upload(images, png), image);
          assert.deepEqual((await binary(image.id).expect(200)).body, png);
        });

        let collection, otherCollection, activeDisplay, inactiveDisplay;
        const revisions = async () => Promise.all([activeDisplay, inactiveDisplay].map(async display => {
          const row = await prisma.display.findUniqueOrThrow({ where: { id: display.id } });
          return [row.configurationRevision, row.contentRevision];
        }));
        const shift = (before, n) => before.map(([config, content]) => [config, content + n]);
        const create = body => write('post', playlists, 201, { body });
        await t.test('playlist metadata is paginated and edits invalidate content for every linked Display', async () => {
          await write('post', playlists, 400, { body: { title: '  ' } });
          collection = await create({ title: '  Synthetic playlist  ' });
          otherCollection = await create({ title: 'Other synthetic playlist', defaultDisplaySeconds: '12' });
          assert.equal(collection.title, 'Synthetic playlist');
          assert.equal(collection.defaultDisplaySeconds, 10);
          assert.equal(otherCollection.defaultDisplaySeconds, 12);
          assert.deepEqual(collection.items, []);
          const page = await read(playlists, { query: { pageSize: 1 } });
          assert.equal(page.total, 2);
          assert.equal(page.items[0].itemCount, 0);
          assert.equal('items' in page.items[0], false);
          assert.deepEqual(await read(playlist, { id: collection.id }), collection);
          assert.equal((await read(playlist, { id: randomUUID() }, 404)).code, 'display_media_playlist_not_found');
          activeDisplay = await prisma.display.create({ data: { name: 'Synthetic active Display' } });
          inactiveDisplay = await prisma.display.create({ data: { name: 'Synthetic inactive Display' } });
          for (const [display, active] of [[activeDisplay, true], [inactiveDisplay, false]]) {
            await prisma.displayMediaPlaylistAssignment.create({ data: {
              displayId: display.id, playlistId: collection.id, position: 0, active, scheduleType: 'WEEKLY', weekdays: [1],
            } });
          }
          const before = await revisions();
          const patch = (body, status) => write('patch', playlist, status, { id: collection.id, body });
          assert.equal((await patch({}, 400)).code, 'display_media_playlist_empty_update');
          await patch({ title: null }, 500);
          assert.deepEqual(await revisions(), before);
          assert.deepEqual(await read(playlist, { id: collection.id }), collection);
          const edited = await patch({ title: '  Renamed  ', defaultDisplaySeconds: 18 }, 200);
          assert.equal(edited.title, 'Renamed');
          assert.equal(edited.defaultDisplaySeconds, 18);
          assert.deepEqual(await revisions(), shift(before, 1));
        });

        let ordered;
        await t.test('repeated media and full reorder preserve distinct item identities and touch content revisions', async () => {
          const before = await revisions();
          const append = (mediaId, status = 201, id = collection.id) => write('post', items, status, { id, body: { mediaId } });
          assert.equal((await append(randomUUID(), 404)).code, 'display_media_not_found');
          const foreign = (await append(image.id, 201, otherCollection.id)).items[0];
          await append(image.id);
          await append(image.id);
          const added = await append(video.id);
          const itemIds = added.items.map(row => row.id);
          assert.deepEqual(added.items.map(row => row.media.id), [image.id, image.id, video.id]);
          assert.equal(new Set(itemIds).size, 3);
          assert.equal((await read(playlists)).items.find(row => row.id === collection.id).itemCount, 3);
          const reorder = (ids, status) => write('patch', order, status, { id: collection.id, body: { itemIds: ids } });
          assert.equal((await reorder(itemIds.slice(0, 2), 400)).code, 'display_media_playlist_invalid_order');
          assert.equal((await reorder([itemIds[0], itemIds[1], foreign.id], 400)).code, 'display_media_playlist_invalid_order');
          await reorder([itemIds[0], itemIds[0], itemIds[2]], 400);
          await reorder([], 400);
          assert.deepEqual(await revisions(), shift(before, 3));

          const reversed = itemIds.toReversed();
          ordered = await reorder(reversed, 200);
          assert.deepEqual(ordered.items.map(row => [row.id, row.position]), reversed.map((id, i) => [id, i]));
          assert.deepEqual(await revisions(), shift(before, 4));
          assert.equal((await write('delete', item, 404, { id: collection.id, itemId: foreign.id })).code, 'display_media_playlist_item_not_found');
        });

        await t.test('item removal rolls back on revision failure and playlist deletion preserves media', async () => {
          const before = await revisions();
          const removeItem = status => write('delete', item, status, { id: collection.id, itemId: ordered.items[0].id });
          const removePlaylist = status => write('delete', playlist, status, { id: collection.id });
          await fixture.client.query(`
            CREATE FUNCTION reject_media_revision() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN RAISE EXCEPTION 'synthetic revision failure'; END $$;
            CREATE TRIGGER reject_media_revision BEFORE UPDATE ON "Display"
            FOR EACH ROW EXECUTE FUNCTION reject_media_revision();
          `);
          try {
            await removeItem(500);
            assert.deepEqual(await read(playlist, { id: collection.id }), ordered);
            assert.deepEqual(await revisions(), before);
          } finally {
            await fixture.client.query('DROP TRIGGER reject_media_revision ON "Display"');
          }
          assert.deepEqual((await removeItem(200)).items.map(row => row.position), [0, 1]);
          assert.deepEqual(await revisions(), shift(before, 1));
          await prisma.displayMediaPlaylistAssignment.deleteMany({ where: { displayId: activeDisplay.id } });
          assert.equal((await removePlaylist(409)).code, 'display_media_playlist_assigned');
          await prisma.displayMediaPlaylistAssignment.deleteMany({ where: { displayId: inactiveDisplay.id } });
          const deleted = await removePlaylist(200);
          assert.deepEqual(deleted, { id: collection.id, title: 'Renamed', deleted: true });
          await read(playlist, { id: collection.id }, 404);
          assert.equal(await prisma.displayMediaPlaylistItem.count({ where: { playlistId: collection.id } }), 0);
          assert.equal(await prisma.displayMedia.count(), 2);
          assert.deepEqual(await readFile(mediaPath(image)), png);
          await assertIncomingEmpty();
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
        assert.equal(path.dirname(resolved), parent);
        assert.ok(path.basename(resolved).startsWith(prefix));
        await rm(resolved, { recursive: true, force: true });
      }
    }
  }
});
