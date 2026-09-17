import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { stat } from "fs/promises";
import { DisplayMediaStorage } from "src/display-media/display-media.storage";
import { DisplayProductImageService } from "src/display-product-listing/display-product-image.service";
import { DisplayProductSnapshotService } from "src/display-product-listing/display-product-snapshot.service";
import { PrismaService } from "src/db/prisma/prisma.service";
import { DisplayPrincipal } from "./display-auth.types";

@Injectable()
export class DisplayContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: DisplayMediaStorage,
    private readonly productSnapshots: DisplayProductSnapshotService,
    private readonly productImages: DisplayProductImageService,
  ) {}

  async getManifest(
    principal: DisplayPrincipal,
    currentRevision?: string,
    currentProductsRevision?: string,
  ) {
    const credentialWhere = {
      id: principal.displayId,
      device: {
        is: {
          id: principal.deviceId,
          status: "LINKED" as const,
          credentialVersion: principal.credentialVersion,
        },
      },
    };
    const head = await this.prisma.display.findFirst({
      where: credentialWhere,
      select: { id: true, contentRevision: true, timeZone: true },
    });
    if (!head) throw this.invalidCredential();
    if (!head.timeZone) {
      throw new NotFoundException({
        code: "display_content_timezone_missing",
        message:
          "Configure a localização do Display antes de sincronizar conteúdo.",
      });
    }

    const serverTime = new Date().toISOString();
    let productContent: Awaited<
      ReturnType<DisplayProductSnapshotService["getDisplaySnapshot"]>
    > | null = null;
    try {
      productContent = await this.productSnapshots.getDisplaySnapshot(head.id);
    } catch {
      // Produtos são complementares nesta etapa. Uma indisponibilidade do
      // VRMaster não pode interromper a sincronização das mídias já existente.
      productContent = null;
    }
    const parsedRevision = Number(currentRevision);
    const productsAreCurrent =
      productContent === null ||
      currentProductsRevision === undefined ||
      (productContent !== null &&
        currentProductsRevision === productContent.revision);
    if (
      currentRevision !== undefined &&
      Number.isSafeInteger(parsedRevision) &&
      parsedRevision === head.contentRevision &&
      productsAreCurrent
    ) {
      return {
        displayId: head.id,
        revision: head.contentRevision,
        timeZone: head.timeZone,
        serverTime,
        upToDate: true as const,
        productsRevision: productContent?.revision ?? null,
        productsAvailable: productContent !== null,
      };
    }

    const display = await this.prisma.display.findFirst({
      where: {
        ...credentialWhere,
      },
      select: {
        id: true,
        contentRevision: true,
        timeZone: true,
        playlistAssignments: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            position: true,
            active: true,
            scheduleType: true,
            specificStartLocal: true,
            specificEndLocal: true,
            weekdays: true,
            dailyStartTime: true,
            dailyEndTime: true,
            validFromLocalDate: true,
            validUntilLocalDate: true,
            playlist: {
              select: {
                id: true,
                title: true,
                defaultDisplaySeconds: true,
                items: {
                  orderBy: { position: "asc" },
                  select: {
                    id: true,
                    position: true,
                    media: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!display) throw this.invalidCredential();
    if (!display.timeZone) {
      throw new NotFoundException({
        code: "display_content_timezone_missing",
        message:
          "Configure a localização do Display antes de sincronizar conteúdo.",
      });
    }
    return {
      displayId: display.id,
      revision: display.contentRevision,
      timeZone: display.timeZone,
      serverTime,
      upToDate: false as const,
      productsRevision: productContent?.revision ?? null,
      productsGeneratedAt: productContent?.generatedAt ?? null,
      productsAvailable: productContent !== null,
      productListings: productContent?.listings ?? null,
      playlists: display.playlistAssignments.map((assignment) => ({
        assignmentId: assignment.id,
        playlistId: assignment.playlist.id,
        title: assignment.playlist.title,
        order: assignment.position,
        active: assignment.active,
        defaultDisplaySeconds: assignment.playlist.defaultDisplaySeconds,
        schedule: {
          type: assignment.scheduleType,
          specificStartLocal: assignment.specificStartLocal,
          specificEndLocal: assignment.specificEndLocal,
          weekdays: assignment.weekdays,
          dailyStartTime: assignment.dailyStartTime,
          dailyEndTime: assignment.dailyEndTime,
          validFromLocalDate: assignment.validFromLocalDate,
          validUntilLocalDate: assignment.validUntilLocalDate,
        },
        items: assignment.playlist.items.map((item) => ({
          itemId: item.id,
          order: item.position,
          media: {
            id: item.media.id,
            originalName: item.media.originalName,
            type: item.media.type,
            mimeType: item.media.mimeType,
            sizeBytes: Number(item.media.sizeBytes),
            sha256: item.media.sha256,
            widthPixels: item.media.widthPixels,
            heightPixels: item.media.heightPixels,
            durationSeconds: item.media.durationSeconds,
            downloadUrl: `/displays/content/media/${item.media.id}`,
          },
        })),
      })),
    };
  }

  async getProductImageFile(
    principal: DisplayPrincipal,
    listingId: string,
    productId: number,
    imageHash: string,
  ) {
    const assignment =
      await this.prisma.displayProductListingAssignment.findFirst({
        where: {
          displayId: principal.displayId,
          active: true,
          listingId,
          display: {
            device: {
              is: {
                id: principal.deviceId,
                status: "LINKED",
                credentialVersion: principal.credentialVersion,
              },
            },
          },
          listing: {
            status: "ACTIVE",
            products: { some: { productId } },
          },
        },
        select: { listing: { select: { storeId: true } } },
      });
    if (!assignment) {
      throw new NotFoundException({
        code: "display_product_image_not_found",
        message: "A imagem não pertence ao conteúdo atual deste Display.",
      });
    }
    return this.productImages.getProductImageVersion(
      assignment.listing.storeId,
      productId,
      imageHash,
    );
  }

  async getMediaFile(principal: DisplayPrincipal, mediaId: string) {
    const media = await this.prisma.displayMedia.findFirst({
      where: {
        id: mediaId,
        playlistItems: {
          some: {
            playlist: {
              displayAssignments: {
                some: {
                  displayId: principal.displayId,
                  display: {
                    device: {
                      is: {
                        id: principal.deviceId,
                        status: "LINKED",
                        credentialVersion: principal.credentialVersion,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!media) {
      throw new NotFoundException({
        code: "display_content_media_not_found",
        message: "A mídia não pertence ao conteúdo atual deste Display.",
      });
    }

    const absolutePath = this.storage.resolveStorageKey(media.storageKey);
    try {
      const fileStats = await stat(absolutePath);
      if (!fileStats.isFile() || BigInt(fileStats.size) !== media.sizeBytes) {
        throw new Error("invalid-media-file");
      }
    } catch {
      throw new NotFoundException({
        code: "display_content_media_file_not_found",
        message: "O arquivo desta mídia não está disponível no armazenamento.",
      });
    }

    return {
      absolutePath,
      originalName: media.originalName,
      mimeType: media.mimeType,
      sha256: media.sha256,
    };
  }

  private invalidCredential() {
    return new UnauthorizedException({
      code: "display_credential_invalid",
      message: "Credencial do Display invalida.",
    });
  }
}
