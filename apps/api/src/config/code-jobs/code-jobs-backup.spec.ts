import { CodeJobsService } from "./code-jobs.service";
import { Readable } from "node:stream";

describe("Backup API compatibility", () => {
  const oldEnv = process.env;
  afterEach(() => {
    process.env = oldEnv;
  });

  it("lists verified full backups across database name changes and identifies old dumps separately", async () => {
    process.env = { ...oldEnv, BACKUP_INSTALLATION_ID: "my-installation" };
    const service = Object.create(CodeJobsService.prototype) as any;
    const full = (
      id: string,
      state = "complete",
      installationId = "my-installation",
    ) => ({
      id,
      name: `${id}.pdtbackup`,
      appProperties: {
        pdtBackupFormat: "1",
        installationId,
        state,
        verified: "true",
      },
    });
    const list = jest
      .fn()
      .mockResolvedValue({
        data: {
          files: [
            full("source-database"),
            full("other", "complete", "different-installation"),
            full("unfinished", "uploading"),
            { id: "legacy", name: "newdb_old.dump" },
            { id: "old-name", name: "olddb_old.dump" },
          ],
        },
      });
    service.buildDriveClient = jest
      .fn()
      .mockResolvedValue({ drive: { files: { list } }, folderId: "folder" });
    service.parseDatabaseUrl = jest.fn().mockReturnValue({ database: "newdb" });
    const result = await service.listGoogleDriveBackupFiles();
    expect(
      result.items.map((file) => [file.id, file.kind, file.restoreMode]),
    ).toEqual([
      ["source-database", "complete", "offline"],
      ["legacy", "database", "database"],
    ]);
  });

  it("refuses online restoration of a complete package", async () => {
    const service = Object.create(CodeJobsService.prototype) as any;
    service.buildDriveClient = jest
      .fn()
      .mockResolvedValue({
        drive: {
          files: {
            get: jest
              .fn()
              .mockResolvedValue({
                data: {
                  id: "full",
                  name: "full.pdtbackup",
                  parents: ["folder"],
                },
              }),
          },
        },
        folderId: "folder",
      });
    service.parseDatabaseUrl = jest
      .fn()
      .mockReturnValue({ database: "destination" });
    service.resolvePgRestoreCommand = jest.fn().mockResolvedValue("pg_restore");
    await expect(
      service.restoreGoogleDriveBackup({ fileId: "full" }),
    ).rejects.toThrow("backup:restore");
  });

  it.each([null, new Date(Date.now() - 48 * 3600_000), new Date()])(
    "reports freshness from verified full backups: %s",
    async (finishedAt) => {
      process.env = { ...oldEnv, BACKUP_MAX_AGE_HOURS: "36" };
      const service = Object.create(CodeJobsService.prototype) as any;
      service.prisma = {
        codeJobRun: {
          findFirst: jest
            .fn()
            .mockResolvedValue(finishedAt ? { finishedAt } : null),
        },
      };
      service.fullBackup = {
        readiness: jest.fn().mockResolvedValue({ ready: true }),
      };
      const result = await service.getGoogleDriveBackupHealth();
      expect(result.healthy).toBe(
        !!finishedAt && Date.now() - finishedAt.getTime() < 36 * 3600_000,
      );
      expect(
        service.prisma.codeJobRun.findFirst.mock.calls[0][0].where.AND,
      ).toContainEqual({ log: { path: ["verified"], equals: true } });
    },
  );

  it("tests write, read and deletion on Drive, without claiming a database restore", async () => {
    const service = Object.create(CodeJobsService.prototype) as any;
    let payload: Buffer;
    const files = {
      create: jest.fn().mockImplementation(async (params) => {
        const chunks = [];
        for await (const chunk of params.media.body) chunks.push(chunk);
        payload = Buffer.concat(chunks);
        return { data: { id: "probe" } };
      }),
      get: jest
        .fn()
        .mockImplementation(async (params) =>
          params.alt === "media"
            ? { data: Readable.from([payload]) }
            : {
                data: {
                  id: "folder",
                  mimeType: "application/vnd.google-apps.folder",
                  name: "Backup",
                },
              },
        ),
      delete: jest.fn().mockResolvedValue({}),
    };
    service.buildDriveClient = jest
      .fn()
      .mockResolvedValue({ drive: { files }, folderId: "folder" });
    await expect(service.testGoogleDriveBackupConfig()).resolves.toMatchObject({
      ok: true,
      verification: "drive-read-write",
    });
    expect(files.delete).toHaveBeenCalledWith({
      fileId: "probe",
      supportsAllDrives: true,
    });
    expect(payload!.length).toBe(36);
  });
});
