import { ConflictException } from "@nestjs/common";
import { AppReleaseProduct, MobileAppPlatform } from "@prisma/client";
import { MobileUpdatesService } from "./mobile-updates.service";

const request = {
  protocol: "https",
  headers: { host: "connect.example.com" },
};

function release(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    product: AppReleaseProduct.PDT_DISPLAY,
    platform: MobileAppPlatform.ANDROID,
    versionName: "1.2.0",
    buildNumber: 12,
    storagePath: "display-updates/android/12.apk",
    downloadFilename: "pdt-display-1.2.0+12.apk",
    originalFilename: "display.apk",
    mimeType: "application/vnd.android.package-archive",
    fileSizeBytes: 1234n,
    sha256: "a".repeat(64),
    changelog: null,
    isPublished: true,
    isLatest: true,
    isRequired: false,
    publishedAt: new Date("2026-09-07T10:00:00.000Z"),
    createdAt: new Date("2026-09-07T09:00:00.000Z"),
    createdByUserId: null,
    createdByUser: null,
    ...overrides,
  };
}

function setup() {
  const prisma = {
    mobileAppRelease: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      delete: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const storage = {
    finalizeAndroidUpload: jest.fn(),
    deleteStoredFile: jest.fn(),
  };
  return {
    prisma,
    storage,
    service: new MobileUpdatesService(prisma as never, storage as never),
  };
}

describe("MobileUpdatesService release channels", () => {
  it("mantém listagens Mobile e PDT Display isoladas", async () => {
    const { prisma, service } = setup();
    prisma.mobileAppRelease.findMany.mockResolvedValue([]);

    await service.listAndroidReleases(request);
    expect(prisma.mobileAppRelease.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          product: AppReleaseProduct.PDT_MOBILE,
        }),
      }),
    );

    await service.listDisplayAndroidReleases(request);
    expect(prisma.mobileAppRelease.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          product: AppReleaseProduct.PDT_DISPLAY,
        }),
      }),
    );
  });

  it("expõe latest do Display com versionCode e link público próprios", async () => {
    const { prisma, service } = setup();
    prisma.mobileAppRelease.findFirst.mockResolvedValue(release());

    await expect(
      service.getLatestDisplayAndroidReleaseMetadata(request),
    ).resolves.toEqual(
      expect.objectContaining({
        product: "pdt-display",
        versionName: "1.2.0",
        buildNumber: 12,
        versionCode: 12,
        downloadUrl:
          "https://connect.example.com/api/display-updates/android/public/releases/1/download",
      }),
    );
    expect(prisma.mobileAppRelease.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          product: AppReleaseProduct.PDT_DISPLAY,
          isPublished: true,
        }),
        orderBy: [{ buildNumber: "desc" }, { publishedAt: "desc" }],
      }),
    );
  });

  it("bloqueia upload do Display com versionCode inferior ao maior cadastrado", async () => {
    const { prisma, storage, service } = setup();
    prisma.mobileAppRelease.findUnique.mockResolvedValue(null);
    prisma.mobileAppRelease.findFirst.mockResolvedValue({ buildNumber: 12 });

    await expect(
      service.createDisplayAndroidRelease({
        file: { originalname: "display.apk" } as Express.Multer.File,
        dto: { versionName: "1.1.0", buildNumber: 11 },
        createdByUserId: 1,
        req: request,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(storage.finalizeAndroidUpload).not.toHaveBeenCalled();
  });

  it("não entrega release rascunho pelo link público individual", async () => {
    const { prisma, service } = setup();
    prisma.mobileAppRelease.findFirst.mockResolvedValue(null);

    await expect(
      service.getDisplayAndroidReleaseDownload(10, true),
    ).rejects.toThrow("Release PDT Display não encontrada");
    expect(prisma.mobileAppRelease.findFirst).toHaveBeenCalledWith({
      where: {
        id: 10,
        product: AppReleaseProduct.PDT_DISPLAY,
        platform: MobileAppPlatform.ANDROID,
        isPublished: true,
      },
    });
  });
});
