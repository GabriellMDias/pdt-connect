const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { randomUUID } = require("node:crypto");
require("ts-node").register({ transpileOnly: true });
require("tsconfig-paths/register");
const { PGlite } = require("@electric-sql/pglite");
const {
  DisplayPlaylistService,
} = require("../src/display/display-playlist.service");

// Translate the service's Prisma delegates into SQL, retaining the real migration
// constraints and transaction rollback. Advisory-lock concurrency is not simulated.
function clientFor(db) {
  const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
  const display = {
    findUnique: async ({ where }) => {
      const [result] = await rows('SELECT * FROM "Display" WHERE id = $1', [
        where.id,
      ]);
      if (!result) return null;
      const assignments = await rows(
        'SELECT * FROM "DisplayMediaPlaylistAssignment" WHERE "displayId" = $1 ORDER BY position',
        [where.id],
      );
      for (const assignment of assignments) {
        const [playlist] = await rows(
          'SELECT * FROM "DisplayMediaPlaylist" WHERE id = $1',
          [assignment.playlistId],
        );
        playlist.items = await rows(
          `
          SELECT i.id, m.id AS "mediaId", m.type, m."sizeBytes"
          FROM "DisplayMediaPlaylistItem" i JOIN "DisplayMedia" m ON m.id = i."mediaId"
          WHERE i."playlistId" = $1 ORDER BY i.position
        `,
          [playlist.id],
        );
        playlist.items = playlist.items.map((item) => ({
          id: item.id,
          media: {
            id: item.mediaId,
            type: item.type,
            sizeBytes: BigInt(item.sizeBytes),
          },
        }));
        assignment.playlist = playlist;
      }
      return { ...result, playlistAssignments: assignments };
    },
    update: async ({ where }) =>
      (
        await rows(
          `
      UPDATE "Display" SET "configurationRevision" = "configurationRevision" + 1,
        "contentRevision" = "contentRevision" + 1 WHERE id = $1 RETURNING *
    `,
          [where.id],
        )
      )[0],
  };
  return {
    $queryRaw: async () => [],
    display,
    displayMediaPlaylistAssignment: {
      deleteMany: async ({ where }) => {
        const result = await rows(
          'DELETE FROM "DisplayMediaPlaylistAssignment" WHERE id = $1 AND "displayId" = $2 RETURNING id',
          [where.id, where.displayId],
        );
        return { count: result.length };
      },
      findMany: ({ where }) =>
        rows(
          'SELECT * FROM "DisplayMediaPlaylistAssignment" WHERE "displayId" = $1 ORDER BY position',
          [where.displayId],
        ),
      aggregate: async ({ where }) => ({
        _max: (
          await rows(
            'SELECT max(position) AS position FROM "DisplayMediaPlaylistAssignment" WHERE id = ANY($1::uuid[])',
            [where.id.in],
          )
        )[0],
      }),
      update: async ({ where, data }) =>
        (
          await rows(
            'UPDATE "DisplayMediaPlaylistAssignment" SET position = $1 WHERE id = $2 RETURNING *',
            [data.position, where.id],
          )
        )[0],
    },
  };
}

test("Display playlist removal and ordering respect PostgreSQL constraints without losing content", async (t) => {
  const db = new PGlite();
  const displayId = randomUUID();
  const otherDisplayId = randomUUID();
  const playlistIds = [randomUUID(), randomUUID(), randomUUID()];
  const assignmentIds = [randomUUID(), randomUUID(), randomUUID()];
  const otherAssignmentId = randomUUID();
  try {
    await db.exec(`
      CREATE TABLE "Permission" (code TEXT PRIMARY KEY, label TEXT, "useStorePermission" BOOLEAN);
      CREATE TABLE "Display" (
        id UUID PRIMARY KEY, "locationState" TEXT, "locationCityCode" INTEGER,
        "configurationRevision" INTEGER DEFAULT 5, "contentRevision" INTEGER DEFAULT 8
      );
    `);
    for (const migration of [
      "20260905113000_display_media_playlists",
      "20260905183000_display_playlist_schedules",
    ]) {
      await db.exec(
        readFileSync(
          join(__dirname, "../prisma/migrations", migration, "migration.sql"),
          "utf8",
        ),
      );
    }
    await db.query(
      'INSERT INTO "Display" (id, "timeZone") VALUES ($1, $3), ($2, $3)',
      [displayId, otherDisplayId, "America/Sao_Paulo"],
    );
    for (const [index, id] of playlistIds.entries()) {
      await db.query(
        'INSERT INTO "DisplayMediaPlaylist" (id, title, "updatedAt") VALUES ($1, $2, NOW())',
        [id, `Playlist ${index}`],
      );
    }
    const mediaId = randomUUID();
    await db.query(
      `INSERT INTO "DisplayMedia" (id, "originalName", type, "mimeType", "sizeBytes", sha256, "storageKey")
      VALUES ($1, 'test.png', 'IMAGE', 'image/png', 100, $2, $3)`,
      [mediaId, "a".repeat(64), `objects/aa/${"a".repeat(64)}.png`],
    );
    const itemId = randomUUID();
    await db.query(
      'INSERT INTO "DisplayMediaPlaylistItem" (id, "playlistId", "mediaId", position) VALUES ($1, $2, $3, 0)',
      [itemId, playlistIds[1], mediaId],
    );
    const seedAssignments = async (positions) => {
      await db.query(
        'DELETE FROM "DisplayMediaPlaylistAssignment" WHERE "displayId" = $1',
        [displayId],
      );
      for (const [index, position] of positions.entries()) {
        await db.query(
          `INSERT INTO "DisplayMediaPlaylistAssignment"
          (id, "displayId", "playlistId", position, "scheduleType", weekdays, "updatedAt")
          VALUES ($1, $2, $3, $4, 'WEEKLY', ARRAY[1,2,3,4,5,6,7], NOW())`,
          [assignmentIds[index], displayId, playlistIds[index], position],
        );
      }
    };
    await db.query(
      `INSERT INTO "DisplayMediaPlaylistAssignment"
      (id, "displayId", "playlistId", position, "scheduleType", weekdays, "updatedAt")
      VALUES ($1, $2, $3, 0, 'WEEKLY', ARRAY[1], NOW())`,
      [otherAssignmentId, otherDisplayId, playlistIds[1]],
    );
    const prisma = clientFor(db);
    prisma.$transaction = (operation) =>
      db.transaction((tx) => operation(clientFor(tx)));
    const service = new DisplayPlaylistService(prisma);
    const content = async () =>
      (await db.query('SELECT * FROM "DisplayMediaPlaylistItem" ORDER BY id'))
        .rows;
    const originalContent = await content();

    await t.test(
      "removes an empty playlist while retaining a filled playlist and its media",
      async () => {
        await seedAssignments([0, 1]);
        const result = await service.remove(displayId, assignmentIds[0]);
        assert.deepEqual(
          result.items.map((item) => [
            item.id,
            item.position,
            item.playlist.mediaCount,
          ]),
          [[assignmentIds[1], 0, 1]],
        );
        assert.equal(result.configurationRevision, 6);
        assert.equal(result.contentRevision, 9);
        assert.deepEqual(await content(), originalContent);
      },
    );
    await t.test(
      "reorders by swapping existing positions without unique-index collisions",
      async () => {
        await seedAssignments([0, 1, 2]);
        const result = await service.reorder(displayId, {
          assignmentIds: [assignmentIds[2], assignmentIds[0], assignmentIds[1]],
        });
        assert.deepEqual(
          result.items.map((item) => [item.id, item.position]),
          [
            [assignmentIds[2], 0],
            [assignmentIds[0], 1],
            [assignmentIds[1], 2],
          ],
        );
        assert.deepEqual(await content(), originalContent);
      },
    );
    await t.test(
      "compacts gaps left by external cleanup and can unlink a filled playlist",
      async () => {
        await seedAssignments([0, 7, 12]);
        const result = await service.remove(displayId, assignmentIds[1]);
        assert.deepEqual(
          result.items.map((item) => [item.id, item.position]),
          [
            [assignmentIds[0], 0],
            [assignmentIds[2], 1],
          ],
        );
        assert.deepEqual(await content(), originalContent);
      },
    );
    await t.test(
      "can remove the last association and reorder after gaps",
      async () => {
        await seedAssignments([3, 17]);
        const reordered = await service.reorder(displayId, {
          assignmentIds: [assignmentIds[1], assignmentIds[0]],
        });
        assert.deepEqual(
          reordered.items.map((item) => item.position),
          [0, 1],
        );
        await service.remove(displayId, assignmentIds[0]);
        const result = await service.remove(displayId, assignmentIds[1]);
        assert.deepEqual(result.items, []);
        assert.deepEqual(await content(), originalContent);
      },
    );
    await t.test(
      "rejects incomplete order and rolls back when updating the revision fails",
      async () => {
        await seedAssignments([0, 1]);
        await assert.rejects(
          service.reorder(displayId, { assignmentIds: [assignmentIds[0]] }),
          (error) => error.getStatus() === 400,
        );
        await db.exec(`CREATE FUNCTION reject_display_update() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'synthetic revision failure'; END $$;
        CREATE TRIGGER reject_display_update BEFORE UPDATE ON "Display" FOR EACH ROW EXECUTE FUNCTION reject_display_update();`);
        await assert.rejects(
          service.remove(displayId, assignmentIds[0]),
          /synthetic revision failure/,
        );
        await db.exec('DROP TRIGGER reject_display_update ON "Display"');
        const result = await service.list(displayId);
        assert.deepEqual(
          result.items.map((item) => [item.id, item.position]),
          [
            [assignmentIds[0], 0],
            [assignmentIds[1], 1],
          ],
        );
      },
    );
    assert.deepEqual(await content(), originalContent);
    assert.equal(
      (await db.query('SELECT count(*) AS count FROM "DisplayMediaPlaylist"'))
        .rows[0].count,
      3,
    );
    assert.equal(
      (await db.query('SELECT count(*) AS count FROM "DisplayMedia"')).rows[0]
        .count,
      1,
    );
    const other = await service.list(otherDisplayId);
    assert.deepEqual(
      other.items.map((item) => [item.id, item.position]),
      [[otherAssignmentId, 0]],
    );
    assert.equal(other.contentRevision, 8);
  } finally {
    await db.close();
  }
});
