import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { retainCompleteBackups, uploadCompleteBackup } from "./backup-drive";
import type { BackupManifest } from "./backup-archive";

describe("Drive publication and retention", () => {
  let root: string;
  const payload = Buffer.from("synthetic encrypted archive fixture");
  const manifest = {
    installationId: "instance-a",
    backupId: "test",
  } as BackupManifest;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "pdt-drive-test-"));
    await writeFile(join(root, "test.pdtbackup"), payload);
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  function remote(md5 = createHash("md5").update(payload).digest("hex")) {
    const files = {
      get: jest.fn().mockResolvedValue({
        data: { id: "new", size: String(payload.length), md5Checksum: md5 },
      }),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn(),
      list: jest.fn(),
    };
    const auth = {
      request: jest
        .fn()
        .mockResolvedValueOnce({
          headers: { location: "https://www.googleapis.com/upload/test" },
        })
        .mockResolvedValueOnce({ status: 200, data: { id: "new" } }),
    };
    return { files, drive: { files } as any, auth: auth as any };
  }

  it("marks complete only after remote size/checksum verification", async () => {
    const { files, drive, auth } = remote();
    await expect(
      uploadCompleteBackup(
        drive,
        auth,
        "folder",
        join(root, "test.pdtbackup"),
        manifest,
      ),
    ).resolves.toBe("new");
    expect(auth.request.mock.calls[0][0].params.uploadType).toBe("resumable");
    expect(auth.request.mock.calls[0][0].data.appProperties.state).toBe(
      "uploading",
    );
    expect(files.update).toHaveBeenCalledWith(
      expect.objectContaining({
        requestBody: { appProperties: { state: "complete", verified: "true" } },
      }),
    );
  });

  it("does not publish a corrupted remote generation", async () => {
    const { files, drive, auth } = remote("bad-checksum");
    await expect(
      uploadCompleteBackup(
        drive,
        auth,
        "folder",
        join(root, "test.pdtbackup"),
        manifest,
      ),
    ).rejects.toThrow("Integridade");
    expect(files.update).not.toHaveBeenCalled();
  });

  it("recovers a final-chunk connection failure by querying the resumable session", async () => {
    const { files, drive, auth } = remote();
    auth.request
      .mockReset()
      .mockResolvedValueOnce({
        headers: { location: "https://www.googleapis.com/upload/test" },
      })
      .mockRejectedValueOnce(new Error("synthetic connection loss"))
      .mockResolvedValueOnce({ status: 200, data: { id: "new" } });
    await expect(
      uploadCompleteBackup(
        drive,
        auth,
        "folder",
        join(root, "test.pdtbackup"),
        manifest,
      ),
    ).resolves.toBe("new");
    expect(auth.request.mock.calls[2][0].headers["Content-Range"]).toBe(
      `bytes */${payload.length}`,
    );
    expect(files.update).toHaveBeenCalledTimes(1);
  });

  it("retains only complete verified generations of this installation, across pages", async () => {
    const { files, drive } = remote();
    const full = (
      id: string,
      installationId = "instance-a",
      state = "complete",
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
    files.list
      .mockResolvedValueOnce({
        data: {
          files: [
            full("new"),
            full("other", "instance-b"),
            full("incomplete", "instance-a", "uploading"),
            { id: "legacy", name: "source_old.dump" },
          ],
          nextPageToken: "page2",
        },
      })
      .mockResolvedValueOnce({ data: { files: [full("old")] } });
    files.delete.mockResolvedValue({});
    await retainCompleteBackups(drive, "folder", "instance-a", 1, "new");
    expect(files.delete).toHaveBeenCalledTimes(1);
    expect(files.delete).toHaveBeenCalledWith({
      fileId: "old",
      supportsAllDrives: true,
    });
  });
});
