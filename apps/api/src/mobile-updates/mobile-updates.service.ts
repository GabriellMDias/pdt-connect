import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  AppReleaseProduct,
  MobileAppPlatform,
  MobileAppRelease,
  Prisma,
} from "@prisma/client";
import { PrismaService } from "src/db/prisma/prisma.service";
import { CreateMobileReleaseDto } from "./dto/create-mobile-release.dto";
import { UpdateMobileReleaseDto } from "./dto/update-mobile-release.dto";
import { MobileUpdatesStorage } from "./mobile-updates.storage";

type RequestLike = {
  protocol?: string;
  headers?: Record<string, string | string[] | undefined>;
  get?: (headerName: string) => string | undefined;
};

type ReleaseView = {
  id: number;
  product: "pdt-mobile" | "pdt-display";
  platform: "android";
  versionName: string;
  buildNumber: number;
  versionCode: number;
  changelog: string | null;
  isPublished: boolean;
  isLatest: boolean;
  isRequired: boolean;
  publishedAt: string | null;
  createdAt: string;
  originalFilename: string;
  downloadFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256: string;
  downloadUrl: string;
  latestDownloadUrl: string;
  createdByUserId: number | null;
  createdByUserName: string | null;
};

type LatestReleaseMetadata = {
  product: "pdt-mobile" | "pdt-display";
  platform: "android";
  versionName: string;
  buildNumber: number;
  versionCode: number;
  required: boolean;
  publishedAt: string | null;
  changelog: string | null;
  downloadUrl: string;
  sha256: string;
  fileSizeBytes: number;
};

const PRODUCT_CONFIG = {
  [AppReleaseProduct.PDT_MOBILE]: {
    slug: "pdt-mobile" as const,
    route: "mobile-updates",
    label: "Mobile",
    publicIndividualDownload: false,
    enforceIncreasingBuild: false,
  },
  [AppReleaseProduct.PDT_DISPLAY]: {
    slug: "pdt-display" as const,
    route: "display-updates",
    label: "PDT Display",
    publicIndividualDownload: true,
    enforceIncreasingBuild: true,
  },
};

@Injectable()
export class MobileUpdatesService {
  private readonly logger = new Logger(MobileUpdatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MobileUpdatesStorage,
  ) {}

  listAndroidReleases(req: RequestLike): Promise<ReleaseView[]> {
    return this.listReleases(AppReleaseProduct.PDT_MOBILE, req);
  }

  listDisplayAndroidReleases(req: RequestLike): Promise<ReleaseView[]> {
    return this.listReleases(AppReleaseProduct.PDT_DISPLAY, req);
  }

  createAndroidRelease(params: {
    file: Express.Multer.File;
    dto: CreateMobileReleaseDto;
    createdByUserId: number | null;
    req: RequestLike;
  }): Promise<ReleaseView> {
    return this.createRelease(AppReleaseProduct.PDT_MOBILE, params);
  }

  createDisplayAndroidRelease(params: {
    file: Express.Multer.File;
    dto: CreateMobileReleaseDto;
    createdByUserId: number | null;
    req: RequestLike;
  }): Promise<ReleaseView> {
    return this.createRelease(AppReleaseProduct.PDT_DISPLAY, params);
  }

  updateAndroidRelease(
    id: number,
    dto: UpdateMobileReleaseDto,
    req: RequestLike,
  ): Promise<ReleaseView> {
    return this.updateRelease(AppReleaseProduct.PDT_MOBILE, id, dto, req);
  }

  updateDisplayAndroidRelease(
    id: number,
    dto: UpdateMobileReleaseDto,
    req: RequestLike,
  ): Promise<ReleaseView> {
    return this.updateRelease(AppReleaseProduct.PDT_DISPLAY, id, dto, req);
  }

  getLatestAndroidReleaseMetadata(
    req: RequestLike,
  ): Promise<LatestReleaseMetadata> {
    return this.latestMetadata(AppReleaseProduct.PDT_MOBILE, req);
  }

  getLatestDisplayAndroidReleaseMetadata(
    req: RequestLike,
  ): Promise<LatestReleaseMetadata> {
    return this.latestMetadata(AppReleaseProduct.PDT_DISPLAY, req);
  }

  getLatestPublishedAndroidReleaseOrThrow(): Promise<MobileAppRelease> {
    return this.latestPublishedOrThrow(AppReleaseProduct.PDT_MOBILE);
  }

  getLatestPublishedDisplayAndroidReleaseOrThrow(): Promise<MobileAppRelease> {
    return this.latestPublishedOrThrow(AppReleaseProduct.PDT_DISPLAY);
  }

  getAndroidReleaseDownload(id: number): Promise<MobileAppRelease> {
    return this.findReleaseOrThrow(this.prisma, AppReleaseProduct.PDT_MOBILE, id);
  }

  getDisplayAndroidReleaseDownload(
    id: number,
    publicOnly = false,
  ): Promise<MobileAppRelease> {
    return this.findReleaseOrThrow(this.prisma, AppReleaseProduct.PDT_DISPLAY, id, publicOnly);
  }

  deleteDisplayAndroidRelease(id: number): Promise<void> {
    return this.deleteRelease(AppReleaseProduct.PDT_DISPLAY, id);
  }

  private async listReleases(
    product: AppReleaseProduct,
    req: RequestLike,
  ): Promise<ReleaseView[]> {
    const releases = await this.prisma.mobileAppRelease.findMany({
      where: { product, platform: MobileAppPlatform.ANDROID },
      include: { createdByUser: { select: { id: true, name: true } } },
      orderBy: [{ buildNumber: "desc" }, { createdAt: "desc" }],
    });
    return releases.map((release) =>
      this.serializeRelease(product, release, req),
    );
  }

  private withReleaseWrite<T>(
    product: AppReleaseProduct,
    write: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    // The channel may have no rows yet. Read its state only after the previous
    // writer commits, including when the requests reach different API workers.
    const key = `app-release:${product}:${MobileAppPlatform.ANDROID}`;
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
        return write(tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  private async createRelease(
    product: AppReleaseProduct,
    params: {
      file: Express.Multer.File;
      dto: CreateMobileReleaseDto;
      createdByUserId: number | null;
      req: RequestLike;
    },
  ): Promise<ReleaseView> {
    // Reject known conflicts before hashing the APK, then recheck under lock.
    await this.assertBuildCanBeCreated(this.prisma, product, params.dto.buildNumber);
    const finalized = await this.storage.finalizeAndroidUpload({
      file: params.file,
      versionName: params.dto.versionName,
      buildNumber: params.dto.buildNumber,
      product,
    });

    let created;
    let insertedId: number | undefined;
    try {
      created = await this.withReleaseWrite(product, async (tx) => {
        await this.assertBuildCanBeCreated(tx, product, params.dto.buildNumber);
        if (params.dto.publishNow) {
          await tx.mobileAppRelease.updateMany({
            where: {
              product,
              platform: MobileAppPlatform.ANDROID,
              isLatest: true,
            },
            data: { isLatest: false },
          });
        }
        const release = await tx.mobileAppRelease.create({
          data: {
            product,
            platform: MobileAppPlatform.ANDROID,
            versionName: params.dto.versionName.trim(),
            buildNumber: params.dto.buildNumber,
            storagePath: finalized.storagePath,
            downloadFilename: finalized.downloadFilename,
            originalFilename: params.file.originalname,
            mimeType: finalized.mimeType,
            fileSizeBytes: finalized.fileSizeBytes,
            sha256: finalized.sha256,
            changelog: params.dto.changelog?.trim() || null,
            isPublished: Boolean(params.dto.publishNow),
            isLatest: Boolean(params.dto.publishNow),
            isRequired: Boolean(params.dto.required),
            publishedAt: params.dto.publishNow ? new Date() : null,
            createdByUserId: params.createdByUserId,
          },
          include: { createdByUser: { select: { id: true, name: true } } },
        });
        insertedId = release.id;
        return release;
      });
    } catch (error) {
      // After INSERT succeeds a lost COMMIT response can mean the row exists.
      if (insertedId === undefined) {
        await this.removeReleaseFile(finalized.storagePath);
      } else {
        this.logger.warn(
          `Confirmação pendente da release ${insertedId} do ${PRODUCT_CONFIG[product].label}. APK preservada para conferência.`,
        );
      }
      if ((error as { code?: string })?.code === "P2002") {
        throw new ConflictException(
          `Já existe uma release ${PRODUCT_CONFIG[product].label} com build ${params.dto.buildNumber}.`,
        );
      }
      throw error;
    }
    return this.serializeRelease(product, created, params.req);
  }

  private async updateRelease(
    product: AppReleaseProduct,
    id: number,
    dto: UpdateMobileReleaseDto,
    req: RequestLike,
  ): Promise<ReleaseView> {
    const updated = await this.withReleaseWrite(product, async (tx) => {
      const current = await this.findReleaseOrThrow(tx, product, id);
      const nextIsPublished = dto.isPublished ?? current.isPublished;
      const nextIsLatest = dto.isLatest ?? current.isLatest;
      const effectiveIsLatest = nextIsLatest && nextIsPublished;
      const publishingDisplay =
        PRODUCT_CONFIG[product].enforceIncreasingBuild &&
        nextIsPublished &&
        (!current.isPublished || effectiveIsLatest);
      if (publishingDisplay) {
        const highest = await this.highestBuild(tx, product, current.id);
        if (highest && current.buildNumber < highest.buildNumber) {
          throw new ConflictException(
            `O build ${current.buildNumber} não pode substituir o build mais recente ${highest.buildNumber}.`,
          );
        }
      }

      if (effectiveIsLatest) {
        await tx.mobileAppRelease.updateMany({
          where: {
            product,
            platform: MobileAppPlatform.ANDROID,
            isLatest: true,
            id: { not: current.id },
          },
          data: { isLatest: false },
        });
      }
      const saved = await tx.mobileAppRelease.update({
        where: { id: current.id },
        data: {
          changelog:
            dto.changelog === undefined
              ? current.changelog
              : dto.changelog?.trim() || null,
          isPublished: nextIsPublished,
          isLatest: effectiveIsLatest,
          isRequired: dto.isRequired ?? current.isRequired,
          publishedAt: nextIsPublished
            ? (current.publishedAt ?? new Date())
            : null,
        },
        include: { createdByUser: { select: { id: true, name: true } } },
      });
      if (
        product === AppReleaseProduct.PDT_DISPLAY &&
        current.isLatest &&
        !effectiveIsLatest
      ) {
        const replacement = await tx.mobileAppRelease.findFirst({
          where: {
            product,
            platform: MobileAppPlatform.ANDROID,
            isPublished: true,
            id: { not: current.id },
          },
          select: { id: true },
          orderBy: { buildNumber: "desc" },
        });
        if (replacement) {
          await tx.mobileAppRelease.update({
            where: { id: replacement.id },
            data: { isLatest: true },
          });
        }
      }
      return saved;
    });
    return this.serializeRelease(product, updated, req);
  }

  private async latestMetadata(
    product: AppReleaseProduct,
    req: RequestLike,
  ): Promise<LatestReleaseMetadata> {
    const latest = await this.latestPublishedOrThrow(product);
    const config = PRODUCT_CONFIG[product];
    return {
      product: config.slug,
      platform: "android",
      versionName: latest.versionName,
      buildNumber: latest.buildNumber,
      versionCode: latest.buildNumber,
      required: latest.isRequired,
      publishedAt: latest.publishedAt?.toISOString() ?? null,
      changelog: latest.changelog,
      downloadUrl: this.buildAbsoluteUrl(
        req,
        product === AppReleaseProduct.PDT_DISPLAY
          ? `/api/${config.route}/android/public/releases/${latest.id}/download`
          : `/api/${config.route}/android/latest/download`,
      ),
      sha256: latest.sha256,
      fileSizeBytes: Number(latest.fileSizeBytes),
    };
  }

  private async latestPublishedOrThrow(
    product: AppReleaseProduct,
  ): Promise<MobileAppRelease> {
    const latest = await this.prisma.mobileAppRelease.findFirst({
      where: {
        product,
        platform: MobileAppPlatform.ANDROID,
        isPublished: true,
      },
      orderBy:
        product === AppReleaseProduct.PDT_DISPLAY
          ? [{ buildNumber: "desc" }, { publishedAt: "desc" }]
          : [
              { isLatest: "desc" },
              { publishedAt: "desc" },
              { buildNumber: "desc" },
              { createdAt: "desc" },
            ],
    });
    if (!latest) throw this.notFound(product, true);
    return latest;
  }

  private async findReleaseOrThrow(
    client: Prisma.TransactionClient,
    product: AppReleaseProduct,
    id: number,
    publicOnly = false,
  ): Promise<MobileAppRelease> {
    const release = await client.mobileAppRelease.findFirst({
      where: {
        id,
        product,
        platform: MobileAppPlatform.ANDROID,
        ...(publicOnly ? { isPublished: true } : {}),
      },
    });
    if (!release) throw this.notFound(product);
    return release;
  }

  private async deleteRelease(
    product: AppReleaseProduct,
    id: number,
  ): Promise<void> {
    const storagePath = await this.withReleaseWrite(product, async (tx) => {
      const release = await this.findReleaseOrThrow(tx, product, id);
      await tx.mobileAppRelease.delete({ where: { id: release.id } });
      if (release.isLatest) {
        const replacement = await tx.mobileAppRelease.findFirst({
          where: {
            product,
            platform: MobileAppPlatform.ANDROID,
            isPublished: true,
          },
          select: { id: true },
          orderBy: { buildNumber: "desc" },
        });
        if (replacement) {
          await tx.mobileAppRelease.update({
            where: { id: replacement.id },
            data: { isLatest: true },
          });
        }
      }
      return release.storagePath;
    });
    await this.removeReleaseFile(storagePath);
  }

  private async removeReleaseFile(storagePath: string): Promise<void> {
    try {
      await this.storage.deleteStoredFile(storagePath);
    } catch {
      this.logger.warn("Não foi possível excluir a APK sem registro de release.");
    }
  }

  private async assertBuildCanBeCreated(
    client: Prisma.TransactionClient,
    product: AppReleaseProduct,
    buildNumber: number,
  ): Promise<void> {
    const existing = await client.mobileAppRelease.findUnique({
      where: {
        product_platform_buildNumber: {
          product,
          platform: MobileAppPlatform.ANDROID,
          buildNumber,
        },
      },
    });
    if (existing) {
      throw new ConflictException(
        `Já existe uma release ${PRODUCT_CONFIG[product].label} com build ${buildNumber}.`,
      );
    }
    if (PRODUCT_CONFIG[product].enforceIncreasingBuild) {
      const highest = await this.highestBuild(client, product);
      if (highest && buildNumber <= highest.buildNumber) {
        throw new ConflictException(
          `O build do PDT Display deve ser maior que ${highest.buildNumber}.`,
        );
      }
    }
  }

  private highestBuild(
    client: Prisma.TransactionClient,
    product: AppReleaseProduct,
    exceptId?: number,
  ) {
    return client.mobileAppRelease.findFirst({
      where: {
        product,
        platform: MobileAppPlatform.ANDROID,
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { buildNumber: true },
      orderBy: { buildNumber: "desc" },
    });
  }

  private serializeRelease(
    product: AppReleaseProduct,
    release: MobileAppRelease & {
      createdByUser?: { id: number; name: string } | null;
    },
    req: RequestLike,
  ): ReleaseView {
    const config = PRODUCT_CONFIG[product];
    const individualPath = config.publicIndividualDownload
      ? `/api/${config.route}/android/public/releases/${release.id}/download`
      : `/api/${config.route}/android/releases/${release.id}/download`;
    return {
      id: release.id,
      product: config.slug,
      platform: "android",
      versionName: release.versionName,
      buildNumber: release.buildNumber,
      versionCode: release.buildNumber,
      changelog: release.changelog,
      isPublished: release.isPublished,
      isLatest: release.isLatest,
      isRequired: release.isRequired,
      publishedAt: release.publishedAt?.toISOString() ?? null,
      createdAt: release.createdAt.toISOString(),
      originalFilename: release.originalFilename,
      downloadFilename: release.downloadFilename,
      mimeType: release.mimeType,
      fileSizeBytes: Number(release.fileSizeBytes),
      sha256: release.sha256,
      downloadUrl: this.buildAbsoluteUrl(req, individualPath),
      latestDownloadUrl: this.buildAbsoluteUrl(
        req,
        `/api/${config.route}/android/latest/download`,
      ),
      createdByUserId:
        release.createdByUser?.id ?? release.createdByUserId ?? null,
      createdByUserName: release.createdByUser?.name ?? null,
    };
  }

  private notFound(product: AppReleaseProduct, latest = false) {
    const label = PRODUCT_CONFIG[product].label;
    return new NotFoundException(
      latest
        ? `Nenhuma APK ${label} publicada no momento.`
        : `Release ${label} não encontrada.`,
    );
  }

  private buildAbsoluteUrl(req: RequestLike, path: string): string {
    const forwardedProto = req.headers?.["x-forwarded-proto"];
    const protocol =
      (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto) ||
      req.protocol ||
      "https";
    const host = req.get?.("host") || req.headers?.host || "";
    return `${protocol}://${host}${path}`;
  }
}
