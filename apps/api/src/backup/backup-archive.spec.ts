import { randomBytes, randomUUID, createHash } from "node:crypto";
import { Readable } from "node:stream";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  stat,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import * as tar from "tar-stream";
import {
  BackupManifest,
  encryptBackupPayload,
  extractEncryptedArchive,
  safeArchivePath,
  writeEncryptedArchive,
} from "./backup-archive";
import { recoveryEnvironment } from "./backup-config";

describe("Authenticated full backup archive", () => {
  let root: string;
  const key = randomBytes(32);
  const payloads = {
    "database/main.dump": Buffer.from("synthetic database fixture"),
    "runtime/environment.json": Buffer.from('{"JWT_SECRET":"synthetic"}'),
    "files/sped/sample.txt": Buffer.from("|0000|fixture|"),
  };
  let manifest: BackupManifest;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "pdt-backup-test-"));
    for (const [name, content] of Object.entries(payloads)) {
      await mkdir(join(root, "source", name, ".."), { recursive: true });
      await writeFile(join(root, "source", name), content);
    }
    manifest = {
      formatVersion: 1,
      installationId: "test-installation",
      backupId: randomUUID(),
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      consistency: "coordinated-maintenance",
      applicationVersion: "test",
      database: {
        name: "source-db",
        serverVersion: "16",
        dumpVersion: "16",
        migrations: [],
      },
      domains: [],
      files: Object.entries(payloads).map(([path, data]) => ({
        path,
        size: data.length,
        sha256: createHash("sha256").update(data).digest("hex"),
      })),
    };
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("round trips binary files and protected configuration; contains no plaintext secret", async () => {
    const archive = join(root, "backup.pdtbackup");
    await writeEncryptedArchive(join(root, "source"), manifest, archive, key);
    expect((await readFile(archive)).includes(Buffer.from("JWT_SECRET"))).toBe(
      false,
    );
    const restored = await extractEncryptedArchive(
      archive,
      join(root, "recovery"),
      key,
    );
    expect(restored.database.name).toBe("source-db");
    for (const [name, content] of Object.entries(payloads))
      expect(await readFile(join(root, "recovery", name))).toEqual(content);
  });

  it("settles and cancels the producer when the destination cannot be written", async () => {
    await expect(
      writeEncryptedArchive(
        join(root, "source"),
        manifest,
        join(root, "missing-parent/backup.pdtbackup"),
        key,
      ),
    ).rejects.toThrow();
  });

  it.each(["wrong key", "tampered ciphertext"])(
    "rejects %s before extracting plaintext",
    async (mode) => {
      const archive = join(root, "backup.pdtbackup");
      await writeEncryptedArchive(join(root, "source"), manifest, archive, key);
      if (mode === "tampered ciphertext") {
        const data = await readFile(archive);
        data[22] ^= 1;
        await writeFile(archive, data);
      }
      const destination = join(root, "recovery");
      await expect(
        extractEncryptedArchive(
          archive,
          destination,
          mode === "wrong key" ? randomBytes(32) : key,
        ),
      ).rejects.toThrow("autenticar");
      await expect(stat(destination)).rejects.toMatchObject({ code: "ENOENT" });
    },
  );

  it("rejects missing/inconsistent hashes and preserves a pre-existing destination", async () => {
    manifest.files[0].sha256 = "0".repeat(64);
    const archive = join(root, "backup.pdtbackup");
    await writeEncryptedArchive(join(root, "source"), manifest, archive, key);
    await expect(
      extractEncryptedArchive(archive, join(root, "bad"), key),
    ).rejects.toThrow("Integridade");
    const destination = join(root, "existing");
    await mkdir(destination);
    await writeFile(join(destination, "keep"), "untouched");
    await expect(
      extractEncryptedArchive(archive, destination, key),
    ).rejects.toThrow();
    expect(await readFile(join(destination, "keep"), "utf8")).toBe("untouched");
  });

  it.each([
    "../outside",
    "/absolute",
    "files/sped/../../bad",
    "C:/bad",
    "files\\bad",
    "files/sped/CON.txt",
    "files/sped/trailing.",
  ])("rejects unsafe path %s", (name) => {
    expect(() => safeArchivePath(name)).toThrow();
  });

  it.each(["symlink", "duplicate", "unlisted", "missing"])(
    "rejects authenticated but invalid archive: %s",
    async (mode) => {
      const pack = tar.pack();
      const chunks: Buffer[] = [];
      pack.on("data", (chunk) => chunks.push(Buffer.from(chunk as Uint8Array)));
      const ended = new Promise<void>((done) => pack.on("end", done));
      pack.entry({ name: "manifest.json" }, JSON.stringify(manifest));
      for (const [name, data] of Object.entries(payloads)) {
        if (mode === "missing" && name.startsWith("files/")) continue;
        if (mode === "symlink" && name.startsWith("files/"))
          pack.entry({ name, type: "symlink", linkname: "../outside" });
        else pack.entry({ name, type: "file" }, data);
      }
      if (mode === "duplicate")
        pack.entry(
          { name: "database/main.dump" },
          payloads["database/main.dump"],
        );
      if (mode === "unlisted")
        pack.entry({ name: "files/sped/unlisted.txt" }, "bad");
      pack.finalize();
      await ended;
      const archive = join(root, "invalid.pdtbackup");
      await encryptBackupPayload(
        Readable.from([gzipSync(Buffer.concat(chunks))]),
        archive,
        key,
      );
      await expect(
        extractEncryptedArchive(archive, join(root, "recovery"), key),
      ).rejects.toThrow();
      await expect(stat(join(root, "recovery"))).rejects.toMatchObject({
        code: "ENOENT",
      });
    },
  );

  it("does not capture unrelated infrastructure secrets or the backup key", () => {
    const captured = recoveryEnvironment({
      DATABASE_URL: "synthetic",
      DISPLAY_AUTH_SECRET: "synthetic",
      BACKUP_ENCRYPTION_KEY_FILE: "/private/key",
      AWS_SECRET_ACCESS_KEY: "unrelated",
    });
    expect(Object.keys(captured)).toEqual([
      "DATABASE_URL",
      "DISPLAY_AUTH_SECRET",
    ]);
  });

  it("streams multiple authenticated records and rejects truncation of the final record", async () => {
    const binary = randomBytes(17 * 1024 ** 2);
    const name = "files/display-media/objects/large.mp4";
    await mkdir(join(root, "source/files/display-media/objects"), {
      recursive: true,
    });
    await writeFile(join(root, "source", name), binary);
    manifest.files.push({
      path: name,
      size: binary.length,
      sha256: createHash("sha256").update(binary).digest("hex"),
    });
    const archive = join(root, "large.pdtbackup");
    await writeEncryptedArchive(join(root, "source"), manifest, archive, key);
    await extractEncryptedArchive(archive, join(root, "complete"), key);
    expect((await readFile(join(root, "complete", name))).equals(binary)).toBe(
      true,
    );
    const encrypted = await readFile(archive);
    await writeFile(
      join(root, "truncated.pdtbackup"),
      encrypted.subarray(0, encrypted.length - 20),
    );
    await expect(
      extractEncryptedArchive(
        join(root, "truncated.pdtbackup"),
        join(root, "truncated"),
        key,
      ),
    ).rejects.toThrow("autenticar");
    await expect(stat(join(root, "truncated"))).rejects.toMatchObject({
      code: "ENOENT",
    });
  }, 30_000);
});
