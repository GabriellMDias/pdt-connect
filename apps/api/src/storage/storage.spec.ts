import { ConfigService } from "@nestjs/config";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { migrateStorage } from "./storage-migrate";
import { getStorageLayout, getBackupWorkPath } from "./storage-layout";
import { StorageUsageService } from "./storage-usage.service";
import { StorageActivationService } from "./storage-activation.service";
import { MobileUpdatesStorage } from "../mobile-updates/mobile-updates.storage";
import { getSpedStoragePath } from "../analysis/sped-storage.service";
import { getDisplayMediaStorageConfig } from "../display-media/display-media.config";
import { getDisplayProductImageConfig } from "../display-product-listing/display-product-image.config";

describe("Unified application storage", () => {
  let root: string;
  let cwd: string;
  let env: NodeJS.ProcessEnv;
  const put = async (path: string, content = "file") => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
  };
  beforeEach(async () => {
    cwd = process.cwd();
    env = { ...process.env };
    root = await mkdtemp(join(tmpdir(), "pdt-storage-test-"));
    process.chdir(root);
    delete process.env.PDT_STORAGE_PATH;
    delete process.env.SPED_STORAGE_PATH;
    delete process.env.DISPLAY_MEDIA_STORAGE_PATH;
    delete process.env.PRODUCT_IMAGE_STORAGE_PATH;
    delete process.env.BACKUP_ADDITIONAL_FILES;
  });
  afterEach(async () => {
    process.chdir(cwd);
    process.env = env;
    await rm(root, { recursive: true, force: true });
  });

  it("routes SPED, media, product images, APKs and backup staging through one root", () => {
    process.env.PDT_STORAGE_PATH = join(root, "central");
    process.env.SPED_STORAGE_PATH = join(root, "old-sped");
    const config = new ConfigService();
    const layout = getStorageLayout(config);
    expect(getSpedStoragePath()).toBe(join(root, "central/sped"));
    expect(getDisplayMediaStorageConfig(config).rootPath).toBe(
      join(root, "central/display-media"),
    );
    expect(getDisplayProductImageConfig(config).storagePath).toBe(
      join(root, "central/product-images"),
    );
    expect(
      new MobileUpdatesStorage().resolveAbsolutePath(
        "display-updates/android/test.apk",
      ),
    ).toBe(join(root, "central/uploads/display-updates/android/test.apk"));
    expect(new MobileUpdatesStorage().getTempUploadsDir()).toBe(
      join(layout.uploads, "mobile-updates/tmp"),
    );
    expect(getBackupWorkPath()).toBe(join(root, "central/backups/full"));
    expect(() =>
      new MobileUpdatesStorage().resolveAbsolutePath("../outside.apk"),
    ).toThrow();
  });

  it("preserves original paths until an installation explicitly activates the root", () => {
    expect(getStorageLayout().mode).toBe("legacy");
    expect(getStorageLayout().uploads).toBe(join(root, "uploads"));
    process.env.SPED_STORAGE_PATH = join(root, "custom-sped");
    expect(getSpedStoragePath()).toBe(join(root, "custom-sped"));
  });

  it("migrates by verified copy, separates product cache and preserves APK keys and original files", async () => {
    const files = [
      "storage/sped/sample.txt",
      "storage/pdt-display-media/objects/video.mp4",
      "storage/pdt-display-media/product-images/image.jpg",
      "uploads/mobile-updates/android/mobile.apk",
      "uploads/display-updates/android/display.apk",
      "uploads/backups/legacy.dump",
      "uploads/other/file.bin",
    ];
    for (const file of files) await put(join(root, file), file);
    const destination = join(root, "central");
    expect(
      await migrateStorage(destination, new ConfigService(), false),
    ).toMatchObject({ mode: "plan", files: 7 });
    await expect(
      readFile(join(destination, ".pdt-storage-state.json")),
    ).rejects.toMatchObject({ code: "ENOENT" });
    await expect(
      new StorageActivationService(
        new ConfigService({ PDT_STORAGE_PATH: destination }),
      ).onModuleInit(),
    ).rejects.toThrow("storage:migrate");
    expect(
      await migrateStorage(destination, new ConfigService(), true),
    ).toMatchObject({ mode: "copied", files: 7 });
    for (const file of files)
      expect(await readFile(join(root, file), "utf8")).toBe(file);
    expect(
      await readFile(
        join(destination, "uploads/display-updates/android/display.apk"),
        "utf8",
      ),
    ).toBe("uploads/display-updates/android/display.apk");
    expect(
      await readFile(join(destination, "product-images/image.jpg"), "utf8"),
    ).toBe("storage/pdt-display-media/product-images/image.jpg");
    expect(
      await readFile(join(destination, "backups/legacy.dump"), "utf8"),
    ).toBe("uploads/backups/legacy.dump");
    await expect(
      readFile(join(destination, "display-media/product-images/image.jpg")),
    ).rejects.toMatchObject({ code: "ENOENT" });
    await expect(
      new StorageActivationService(
        new ConfigService({ PDT_STORAGE_PATH: destination }),
      ).onModuleInit(),
    ).resolves.toBeUndefined();
    await expect(
      migrateStorage(destination, new ConfigService(), true),
    ).rejects.toThrow("já existe");
  });

  it("rejects destinations nested inside source roots and unsafe names without deleting sources", async () => {
    await put(join(root, "uploads/file.txt"));
    await expect(
      migrateStorage(join(root, "uploads/central"), new ConfigService(), true),
    ).rejects.toThrow("independente");
    expect(await readFile(join(root, "uploads/file.txt"), "utf8")).toBe("file");
  });

  it("measures permanent/temporary/backup/database space separately and caches the scan", async () => {
    const central = join(root, "central");
    const config = new ConfigService({ PDT_STORAGE_PATH: central });
    await put(join(central, "sped/test.txt"), "1234");
    await put(join(central, "product-images/test.jpg"), "123456");
    await put(join(central, "display-media/incoming/test.upload"), "123");
    await put(join(central, "backups/old.dump"), "12345");
    const prisma = {
      $queryRawUnsafe: jest.fn().mockResolvedValue([{ bytes: "1000" }]),
    };
    const service = new StorageUsageService(prisma as any, config);
    const result = await service.usage();
    expect(result).toMatchObject({
      complete: true,
      mode: "centralized",
      persistentFilesBytes: "10",
      temporaryBytes: "3",
      localBackupArtifactsBytes: "5",
      databaseBytes: "1000",
      totalOccupiedReferenceBytes: "1018",
      backup: { referenceBytes: "1010", compressedBytes: null },
    });
    expect(JSON.stringify(result)).not.toContain(root);
    await service.usage();
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledTimes(1);
  });

  it("does not double count nested legacy product caches", async () => {
    await put(
      join(root, "storage/pdt-display-media/product-images/test.jpg"),
      "1234",
    );
    const service = new StorageUsageService(
      { $queryRawUnsafe: jest.fn().mockResolvedValue([{ bytes: "0" }]) } as any,
      new ConfigService(),
    );
    const result = await service.usage();
    expect(result.persistentFilesBytes).toBe("4");
    expect(
      result.domains.find((domain) => domain.name === "display-media").bytes,
    ).toBe("0");
    expect(
      result.domains.find((domain) => domain.name === "product-images").bytes,
    ).toBe("4");
  });

  it("reports unknown database size and inaccessible domains as incomplete, never zero", async () => {
    const central = join(root, "central");
    await put(join(central, "sped"), "not a directory");
    const service = new StorageUsageService(
      {
        $queryRawUnsafe: jest
          .fn()
          .mockRejectedValue(new Error("synthetic secret driver error")),
      } as any,
      new ConfigService({ PDT_STORAGE_PATH: central }),
    );
    const result = await service.usage();
    expect(result).toMatchObject({
      complete: false,
      persistentFilesBytes: null,
      databaseBytes: null,
      totalOccupiedReferenceBytes: null,
      backup: { referenceBytes: null },
    });
    expect(JSON.stringify(result)).not.toContain("secret");
  });
});
