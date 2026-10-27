import { ConfigService } from "@nestjs/config";
import { randomBytes, createHash } from "node:crypto";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  readdir,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { FullBackupService } from "./full-backup.service";
import { extractEncryptedArchive } from "./backup-archive";
import { prepareRecoveredUploads } from "./backup-cli";
import { migrateStorage } from "../storage/storage-migrate";

describe("Complete server backup", () => {
  let root: string;
  let previous: string;
  let oldEnv: NodeJS.ProcessEnv;
  let prisma: any;
  let service: FullBackupService;
  let exclusive: boolean;
  let coordinator: any;
  const data = Buffer.from("synthetic persistent data");
  const digest = createHash("sha256").update(data).digest("hex");
  const key = randomBytes(32);
  async function put(filename: string, content: Buffer | string = data) {
    await mkdir(dirname(filename), { recursive: true });
    await writeFile(filename, content);
  }
  beforeEach(async () => {
    previous = process.cwd();
    oldEnv = { ...process.env };
    root = await mkdtemp(join(tmpdir(), "pdt-full-backup-"));
    process.chdir(root);
    process.env.BACKUP_INSTALLATION_ID = "test-installation";
    process.env.BACKUP_ENCRYPTION_KEY_FILE = join(root, "key");
    process.env.SPED_STORAGE_PATH = join(root, "sped");
    process.env.DATABASE_URL =
      "postgresql://synthetic:synthetic@invalid/source";
    await writeFile(join(root, "key"), key.toString("hex"));
    await put(join(root, "sped/sample.txt"));
    await put(join(root, "media/objects/ab/image.png"));
    await put(join(root, "media/product-images/external.jpg"));
    await put(join(root, "media/incoming/temporary.upload"));
    await put(join(root, "uploads/mobile-updates/android/mobile.apk"));
    await put(join(root, "uploads/display-updates/android/display.apk"));
    await put(join(root, "uploads/mobile-updates/tmp/excluded.apk"));
    await put(join(root, "uploads/backups/old.dump"));
    await put(join(root, "uploads/unknown/orphan.txt"));
    prisma = {
      arquivoAnalise: {
        findMany: jest.fn().mockResolvedValue([
          {
            caminhoRelativo: "sample.txt",
            tamanhoBytes: data.length,
            hashSha256: digest,
          },
        ]),
      },
      displayMedia: {
        findMany: jest.fn().mockResolvedValue([
          {
            storageKey: "objects/ab/image.png",
            sizeBytes: BigInt(data.length),
            sha256: digest,
          },
        ]),
      },
      displayProductImageCache: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { storageKey: "external.jpg", sizeBytes: BigInt(data.length) },
          ]),
      },
      mobileAppRelease: {
        findMany: jest.fn().mockResolvedValue([
          {
            product: "PDT_MOBILE",
            storagePath: "mobile-updates/android/mobile.apk",
            fileSizeBytes: BigInt(data.length),
            sha256: digest,
          },
          {
            product: "PDT_DISPLAY",
            storagePath: "display-updates/android/display.apk",
            fileSizeBytes: BigInt(data.length),
            sha256: digest,
          },
        ]),
      },
      $queryRawUnsafe: jest
        .fn()
        .mockImplementation((sql: string) =>
          sql.startsWith("SHOW")
            ? [{ server_version: "16" }]
            : [{ migration_name: "test-migration" }],
        ),
    };
    exclusive = false;
    coordinator = {
      withExclusive: jest.fn().mockImplementation(async (action) => {
        exclusive = true;
        try {
          return await action();
        } finally {
          exclusive = false;
        }
      }),
    };
    service = new FullBackupService(
      prisma,
      new ConfigService({ DISPLAY_MEDIA_STORAGE_PATH: join(root, "media") }),
      coordinator,
    );
  });
  afterEach(async () => {
    process.chdir(previous);
    process.env = oldEnv;
    await rm(root, { recursive: true, force: true });
  });
  const dump = async (directory: string) => {
    expect(exclusive).toBe(true);
    const file = join(directory, "main.dump");
    await writeFile(file, "synthetic dump");
    return { file, dumpVersion: "pg_dump 16 test" };
  };

  it("backs up all domains, drafts/orphans and recovery config while excluding transient files", async () => {
    const result = await service.create(dump);
    const paths = result.manifest.files.map((file) => file.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        "files/sped/sample.txt",
        "files/display-media/objects/ab/image.png",
        "files/product-images/external.jpg",
        "files/mobile-releases/mobile.apk",
        "files/display-releases/display.apk",
        "files/extra-uploads/unknown/orphan.txt",
        "runtime/environment.json",
        "database/main.dump",
      ]),
    );
    expect(
      paths.some(
        (name) =>
          name.includes("temporary") ||
          name.includes("excluded") ||
          name.includes("old.dump"),
      ),
    ).toBe(false);
    expect(
      result.manifest.domains.find(
        (domain) => domain.name === "display-releases",
      )?.references,
    ).toBe(1);
    await extractEncryptedArchive(result.archive, join(root, "recovery"), key);
    const env = JSON.parse(
      await readFile(join(root, "recovery/runtime/environment.json"), "utf8"),
    );
    expect(env.DATABASE_URL).toContain("/source");
    expect(env.BACKUP_ENCRYPTION_KEY_FILE).toBeUndefined();
    const roots = await prepareRecoveredUploads(join(root, "recovery"));
    expect(
      await readFile(join(roots.uploads, "mobile-updates/android/mobile.apk")),
    ).toEqual(data);
    expect(
      await readFile(
        join(roots.uploads, "display-updates/android/display.apk"),
      ),
    ).toEqual(data);
    expect(await readFile(join(roots.uploads, "unknown/orphan.txt"))).toEqual(
      data,
    );
    await result.cleanup();
    expect(await readdir(join(root, "uploads/backups/full"))).toEqual([]);
  });

  it("uses a stable staged copy after releasing maintenance", async () => {
    coordinator.withExclusive.mockImplementation(async (action) => {
      exclusive = true;
      const manifest = await action();
      exclusive = false;
      await writeFile(join(root, "sped/sample.txt"), "changed after capture");
      return manifest;
    });
    const result = await service.create(dump);
    await extractEncryptedArchive(result.archive, join(root, "recovery"), key);
    expect(
      await readFile(join(root, "recovery/files/sped/sample.txt")),
    ).toEqual(data);
    await result.cleanup();
  });

  it("backs up and recovers the centralized layout without changing stored database keys", async () => {
    const destination = join(root, "central");
    const config = new ConfigService({
      DISPLAY_MEDIA_STORAGE_PATH: join(root, "media"),
    });
    await migrateStorage(destination, config, true);
    process.env.PDT_STORAGE_PATH = destination;
    const centralized = new FullBackupService(
      prisma,
      new ConfigService(),
      coordinator,
    );
    const result = await centralized.create(dump);
    expect(result.manifest.files).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "files/mobile-releases/mobile.apk" }),
        expect.objectContaining({ path: "files/sped/sample.txt" }),
      ]),
    );
    await extractEncryptedArchive(
      result.archive,
      join(root, "central-recovery"),
      key,
    );
    const roots = await prepareRecoveredUploads(join(root, "central-recovery"));
    expect(roots.PDT_STORAGE_PATH).toBe(join(root, "central-recovery/storage"));
    expect(
      await readFile(
        join(roots.uploads, "display-updates/android/display.apk"),
      ),
    ).toEqual(data);
    await result.cleanup();
  });

  it.each(["missing", "missing-media", "mismatch", "legacy"])(
    "rejects %s references and cleans plaintext staging",
    async (kind) => {
      if (kind === "missing") await rm(join(root, "sped/sample.txt"));
      if (kind === "missing-media")
        await rm(join(root, "media/objects/ab/image.png"));
      if (kind === "mismatch")
        await writeFile(join(root, "sped/sample.txt"), "changed");
      if (kind === "legacy")
        prisma.arquivoAnalise.findMany.mockResolvedValue([
          { caminhoRelativo: null, tamanhoBytes: null, hashSha256: null },
        ]);
      await expect(service.create(dump)).rejects.toThrow();
      expect(await readdir(join(root, "uploads/backups/full"))).toEqual([]);
    },
  );

  it("includes explicitly configured server files but rejects the encryption key", async () => {
    const extra = join(root, "proxy.conf");
    await writeFile(extra, "synthetic proxy");
    process.env.BACKUP_ADDITIONAL_FILES = JSON.stringify({
      "proxy.conf": extra,
    });
    const result = await service.create(dump);
    expect(
      result.manifest.files.some(
        (file) => file.path === "files/server-config/proxy.conf",
      ),
    ).toBe(true);
    await result.cleanup();
    process.env.BACKUP_ADDITIONAL_FILES = JSON.stringify({
      key: process.env.BACKUP_ENCRYPTION_KEY_FILE,
    });
    await expect(service.create(dump)).rejects.toThrow("chave");
  });
});
