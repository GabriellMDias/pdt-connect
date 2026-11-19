const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const request = require('supertest');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createAuthenticatedApplication, fixtureEnvironment, seedUsers } = require('./support/authenticated-application.cjs');
const { responseContract } = require('./support/openapi-contract.cjs');
const { displayPlaylistOpenApi } = require('../scripts/display-playlist-openapi.cjs');
const { DisplayPlaylistController } = require('../src/display/display-playlist.controller');
const { DisplayPlaylistService } = require('../src/display/display-playlist.service');

const root = '/api/displays/{displayId}/playlists';
const orderRoute = root + '/order';
const assignmentRoute = root + '/{assignmentId}';
const activeRoute = assignmentRoute + '/active';
const weekly = { type: 'WEEKLY', weekdays: [7, 1, 3] };
const mediaSize = 1048577n;

async function seed(prisma) {
  const seeded = await seedUsers(prisma, ['reader', 'editor']);
  for (const [role, code] of [['reader', 'displays:consultar'], ['editor', 'displays:editar']]) {
    const permission = await prisma.permission.findUniqueOrThrow({ where: { code } });
    await prisma.userPermission.create({ data: { userId: seeded.users[role].id, permissionId: permission.id } });
  }
  return seeded;
}

test('Display playlist assignments preserve schedules, position constraints and revisions over actual HTTP', { timeout: 180000 }, async t => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createAuthenticatedApplication({
        controllers: [DisplayPlaylistController],
        providers: [DisplayPlaylistService],
        seed,
      });
      try {
        const http = request(system.app.getHttpServer());
        const validate = responseContract(await displayPlaylistOpenApi());
        const { prisma } = system;
        const tokens = {};
        for (const [role, user] of Object.entries(system.users)) {
          tokens[role] = (await http.post('/api/auth/login')
            .send({ email: user.email, password: system.password }).expect(201)).body.accessToken;
        }
        const main = await prisma.display.create({ data: { name: 'Synthetic Display', timeZone: 'America/Sao_Paulo' } });
        const other = await prisma.display.create({ data: { name: 'Synthetic other Display', timeZone: 'America/Manaus' } });
        const noZone = await prisma.display.create({ data: { name: 'Synthetic Display without time zone' } });
        const media = await prisma.displayMedia.create({ data: {
          originalName: 'synthetic.png', type: 'IMAGE', mimeType: 'image/png',
          sizeBytes: mediaSize, sha256: 'a'.repeat(64), storageKey: 'synthetic.png',
        } });
        const filled = await prisma.displayMediaPlaylist.create({ data: {
          title: 'Synthetic repeated media', items: { create: [0, 1].map(position => ({ position, mediaId: media.id })) },
        } });
        const empty = await prisma.displayMediaPlaylist.create({ data: { title: 'Synthetic empty playlist' } });
        const spare = await prisma.displayMediaPlaylist.create({ data: { title: 'Synthetic spare playlist' } });
        const otherAssignment = await prisma.displayMediaPlaylistAssignment.create({ data: {
          displayId: other.id, playlistId: filled.id, position: 0, scheduleType: 'WEEKLY', weekdays: [1],
        } });
        const call = async (method, route, status, { displayId = main.id, assignmentId, role, body } = {}) => {
          const req = http[method](route.replace('{displayId}', displayId).replace('{assignmentId}', assignmentId ?? 'invalid'));
          if (role) req.auth(tokens[role], { type: 'bearer' });
          if (body !== undefined) req.send(body);
          const response = await req.expect(status);
          validate(method, route, response);
          return response.body;
        };
        const list = (displayId = main.id) => call('get', root, 200, { displayId, role: 'reader' });
        const write = (method, route, status, body, options = {}) => call(method, route, status, { role: 'editor', body, ...options });
        const create = (playlistId, body = {}, status = 201, options) =>
          write('post', root, status, { playlistId, schedule: weekly, ...body }, options);
        const revisions = result => [result.configurationRevision, result.contentRevision];
        const positions = result => result.items.map(item => [item.id, item.position]);

        await t.test('read and write guards precede validation and use separate permissions', async () => {
          for (const [method, route] of [['get', root], ['post', root], ['patch', orderRoute], ['patch', activeRoute], ['patch', assignmentRoute], ['delete', assignmentRoute]]) {
            await call(method, route, 401, { displayId: 'invalid' });
            await call(method, route, 403, { displayId: 'invalid', role: method === 'get' ? 'editor' : 'reader' });
          }
          await call('get', root, 400, { displayId: 'invalid', role: 'reader' });
          assert.equal((await call('get', root, 404, { displayId: randomUUID(), role: 'reader' })).code, 'display_not_found');
          const unconfigured = await list(noZone.id);
          assert.equal(unconfigured.timeZone, null);
          assert.deepEqual(unconfigured.items, []);
          assert.deepEqual(revisions(await list()), revisions(main));
        });

        let filledId, emptyId;
        await t.test('creation appends per Display, defaults activity and reports distinct bytes, including empty playlists', async () => {
          const first = await create(filled.id, { active: null });
          filledId = first.items[0].id;
          const second = await create(empty.id, { active: false });
          emptyId = second.items[1].id;
          assert.deepEqual(positions(second), [[filledId, 0], [emptyId, 1]]);
          assert.deepEqual(second.items.map(item => item.active), [true, false]);
          assert.deepEqual(second.items[0].schedule.weekdays, [1, 3, 7]);
          assert.equal(second.items[0].schedule.dailyStartTime, null);
          assert.deepEqual(second.items.map(item => [item.playlist.mediaCount, item.playlist.totalSizeBytes]), [[2, String(mediaSize)], [0, '0']]);
          assert.deepEqual(revisions(second), revisions(main).map(revision => revision + 2));
          assert.equal((await create(filled.id, {}, 409)).code, 'display_playlist_already_assigned');
          assert.equal((await create(randomUUID(), {}, 404)).code, 'display_media_playlist_not_found');
          assert.deepEqual(await list(), second);
        });

        await t.test('schedules validate real local dates and replace fields while toggle affects only activity', async () => {
          const before = await list();
          const update = (schedule, status = 200, body = {}) =>
            write('patch', assignmentRoute, status, { schedule, ...body }, { assignmentId: filledId });
          for (const schedule of [
            { type: 'SPECIFIC_PERIOD', specificStartLocal: '2026-02-30T10:00', specificEndLocal: '2026-03-01T12:00' },
            { type: 'SPECIFIC_PERIOD', specificStartLocal: '2026-11-19T10:00', specificEndLocal: '2026-11-19T12:00', weekdays: [1] },
            { ...weekly, dailyStartTime: '22:00' },
          ]) assert.equal((await update(schedule, 400)).code, 'display_playlist_invalid_schedule');
          await update({ ...weekly, weekdays: [1, 1] }, 400);
          await write('patch', assignmentRoute, 400, {}, { assignmentId: filledId });
          const zoneError = await create(spare.id, {}, 400, { displayId: noZone.id });
          assert.equal(zoneError.code, 'display_timezone_required');
          assert.deepEqual(await list(), before);

          const overnight = { type: 'WEEKLY_WITH_DATE_RANGE', weekdays: [5],
            dailyStartTime: '22:00', dailyEndTime: '02:00', validFromLocalDate: '2026-11-20', validUntilLocalDate: '2026-11-20' };
          const ranged = await update(overnight, 200, { active: false, playlistId: spare.id });
          assert.deepEqual(ranged.items[0].schedule, { ...overnight, specificStartLocal: null, specificEndLocal: null });
          assert.equal(ranged.items[0].active, true);
          assert.equal(ranged.items[0].playlist.id, filled.id);
          const specific = { type: 'SPECIFIC_PERIOD', specificStartLocal: '2026-11-20T10:00', specificEndLocal: '2026-11-20T12:00' };
          const replaced = await update(specific);
          assert.deepEqual(replaced.items[0].schedule, { ...specific, weekdays: [], dailyStartTime: null, dailyEndTime: null,
            validFromLocalDate: null, validUntilLocalDate: null });
          await write('patch', activeRoute, 400, { active: 'false' }, { assignmentId: filledId });
          const toggled = await write('patch', activeRoute, 200, { active: false }, { assignmentId: filledId });
          assert.deepEqual(toggled.items[0].schedule, replaced.items[0].schedule);
          assert.equal(toggled.items[0].active, false);
          assert.deepEqual(revisions(toggled), revisions(before).map(revision => revision + 3));
        });

        await t.test('order requires the full set and compacts positive gaps without changing other Displays', async () => {
          await prisma.displayMediaPlaylistAssignment.update({ where: { id: emptyId }, data: { position: 12 } });
          const before = await list();
          for (const assignmentIds of [[filledId], [filledId, otherAssignment.id]]) {
            assert.equal((await write('patch', orderRoute, 400, { assignmentIds })).code, 'display_playlist_invalid_order');
          }
          for (const assignmentIds of [[], [filledId, filledId]]) await write('patch', orderRoute, 400, { assignmentIds });
          assert.deepEqual(await list(), before);
          const ordered = await write('patch', orderRoute, 200, { assignmentIds: [emptyId, filledId] });
          assert.deepEqual(positions(ordered), [[emptyId, 0], [filledId, 1]]);
          assert.deepEqual(revisions(ordered), revisions(before).map(revision => revision + 1));
          assert.deepEqual(positions(await list(other.id)), [[otherAssignment.id, 0]]);
        });

        await t.test('unlink scopes by Display and rolls back deletion and position updates on revision failure', async () => {
          const before = await list();
          const foreign = await write('delete', assignmentRoute, 404, undefined, { assignmentId: otherAssignment.id });
          assert.equal(foreign.code, 'display_playlist_assignment_not_found');
          await fixture.client.query(`
            CREATE FUNCTION reject_playlist_revision() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN RAISE EXCEPTION 'synthetic revision failure'; END $$;
            CREATE TRIGGER reject_playlist_revision BEFORE UPDATE ON "Display"
            FOR EACH ROW EXECUTE FUNCTION reject_playlist_revision();
          `);
          try {
            await write('delete', assignmentRoute, 500, undefined, { assignmentId: emptyId });
            assert.deepEqual(await list(), before);
          } finally {
            await fixture.client.query('DROP TRIGGER reject_playlist_revision ON "Display"');
          }
          const result = await write('delete', assignmentRoute, 200, undefined, { assignmentId: emptyId });
          assert.deepEqual(positions(result), [[filledId, 0]]);
          assert.deepEqual(revisions(result), revisions(before).map(revision => revision + 1));
          assert.deepEqual((await write('delete', assignmentRoute, 200, undefined, { assignmentId: filledId })).items, []);
          assert.equal(await prisma.displayMediaPlaylist.count(), 3);
          assert.equal(await prisma.displayMediaPlaylistItem.count(), 2);
          assert.equal(await prisma.displayMedia.count(), 1);
          assert.deepEqual(revisions(await list(other.id)), revisions(other));
        });

        await t.test('concurrent appends to one Display keep two distinct positions and two revision increments', async () => {
          const before = await list();
          await Promise.all([create(empty.id), create(spare.id)]);
          const after = await list();
          assert.deepEqual(after.items.map(item => item.position), [0, 1]);
          assert.deepEqual(new Set(after.items.map(item => item.playlist.id)), new Set([empty.id, spare.id]));
          assert.deepEqual(revisions(after), revisions(before).map(revision => revision + 2));
        });
      } finally {
        await system.close();
      }
    });
  } finally {
    await fixture.close();
  }
});
