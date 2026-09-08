import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DisplayMediaType, Prisma } from "@prisma/client";
import { stat } from "fs/promises";
import { PrismaService } from "src/db/prisma/prisma.service";
import { AddDisplayMediaPlaylistItemDto } from "./dto/add-display-media-playlist-item.dto";
import { CreateDisplayMediaPlaylistDto } from "./dto/create-display-media-playlist.dto";
import { ListDisplayMediaPlaylistsQueryDto } from "./dto/list-display-media-playlists.query.dto";
import { ListDisplayMediaQueryDto } from "./dto/list-display-media.query.dto";
import { ReorderDisplayMediaPlaylistItemsDto } from "./dto/reorder-display-media-playlist-items.dto";
import { UpdateDisplayMediaPlaylistDto } from "./dto/update-display-media-playlist.dto";
import { DisplayMediaStorage } from "./display-media.storage";

const PLAYLIST_INCLUDE = {
  items: {
    orderBy: { position: "asc" as const },
    include: { media: true },
  },
} satisfies Prisma.DisplayMediaPlaylistInclude;

@Injectable()
export class DisplayMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: DisplayMediaStorage,
  ) {}

  async upload(file: Express.Multer.File | undefined, type: DisplayMediaType) {
    const stored = await this.storage.persistUpload(file, type);
    const existing = await this.prisma.displayMedia.findUnique({
      where: { sha256: stored.sha256 },
    });
    if (existing) return this.toMedia(existing);

    try {
      const media = await this.prisma.displayMedia.create({ data: stored });
      return this.toMedia(media);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const concurrent = await this.prisma.displayMedia.findUnique({
          where: { sha256: stored.sha256 },
        });
        if (concurrent) return this.toMedia(concurrent);
      }
      throw error;
    }
  }

  async listMedia(query: ListDisplayMediaQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;
    const where: Prisma.DisplayMediaWhereInput = query.type
      ? { type: query.type }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.displayMedia.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.displayMedia.count({ where }),
    ]);

    return {
      items: items.map((media) => this.toMedia(media)),
      total,
      page,
      pageSize,
    };
  }

  async getMediaFile(mediaId: string) {
    const media = await this.prisma.displayMedia.findUnique({
      where: { id: mediaId },
    });
    if (!media) {
      throw new NotFoundException({
        code: "display_media_not_found",
        message: "Mídia não encontrada.",
      });
    }

    const absolutePath = this.storage.resolveStorageKey(media.storageKey);
    try {
      const fileStats = await stat(absolutePath);
      if (!fileStats.isFile()) throw new Error("not-a-file");
    } catch {
      throw new NotFoundException({
        code: "display_media_file_not_found",
        message: "O arquivo desta mídia não está disponível no armazenamento.",
      });
    }

    return {
      absolutePath,
      originalName: media.originalName,
      mimeType: media.mimeType,
    };
  }

  async createPlaylist(dto: CreateDisplayMediaPlaylistDto) {
    const playlist = await this.prisma.displayMediaPlaylist.create({
      data: {
        title: dto.title,
        defaultDisplaySeconds: dto.defaultDisplaySeconds,
      },
      include: PLAYLIST_INCLUDE,
    });
    return this.toPlaylist(playlist);
  }

  async updatePlaylist(playlistId: string, dto: UpdateDisplayMediaPlaylistDto) {
    if (dto.title === undefined && dto.defaultDisplaySeconds === undefined) {
      throw new BadRequestException({
        code: "display_media_playlist_empty_update",
        message: "Informe ao menos um campo para atualizar a playlist.",
      });
    }

    return this.prisma.$transaction(async (tx) => {
      try {
        const playlist = await tx.displayMediaPlaylist.update({
          where: { id: playlistId },
          data: {
            ...(dto.title !== undefined ? { title: dto.title } : {}),
            ...(dto.defaultDisplaySeconds !== undefined
              ? { defaultDisplaySeconds: dto.defaultDisplaySeconds }
              : {}),
          },
          include: PLAYLIST_INCLUDE,
        });
        await this.bumpAssignedDisplays(tx, playlistId);
        return this.toPlaylist(playlist);
      } catch (error) {
        this.rethrowPlaylistNotFound(error);
      }
    });
  }

  async getPlaylist(playlistId: string) {
    const playlist = await this.prisma.displayMediaPlaylist.findUnique({
      where: { id: playlistId },
      include: PLAYLIST_INCLUDE,
    });
    if (!playlist) throw this.playlistNotFound();
    return this.toPlaylist(playlist);
  }

  async listPlaylists(query: ListDisplayMediaPlaylistsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.displayMediaPlaylist.findMany({
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { _count: { select: { items: true } } },
      }),
      this.prisma.displayMediaPlaylist.count(),
    ]);

    return {
      items: items.map((playlist) => ({
        id: playlist.id,
        title: playlist.title,
        defaultDisplaySeconds: playlist.defaultDisplaySeconds,
        itemCount: playlist._count.items,
        createdAt: playlist.createdAt,
        updatedAt: playlist.updatedAt,
      })),
      total,
      page,
      pageSize,
    };
  }

  async deletePlaylist(playlistId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      try {
        const deleted = await tx.displayMediaPlaylist.delete({
          where: { id: playlistId },
        });
        return {
          id: deleted.id,
          title: deleted.title,
          deleted: true as const,
        };
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2003"
        ) {
          throw new ConflictException({
            code: "display_media_playlist_assigned",
            message:
              "Remova esta playlist dos Displays associados antes de excluí-la.",
          });
        }
        this.rethrowPlaylistNotFound(error);
      }
    });
  }

  async addPlaylistItem(
    playlistId: string,
    dto: AddDisplayMediaPlaylistItemDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      await this.assertPlaylistExists(tx, playlistId);
      const media = await tx.displayMedia.findUnique({
        where: { id: dto.mediaId },
        select: { id: true },
      });
      if (!media) {
        throw new NotFoundException({
          code: "display_media_not_found",
          message: "Mídia não encontrada.",
        });
      }

      const lastPosition = await tx.displayMediaPlaylistItem.aggregate({
        where: { playlistId },
        _max: { position: true },
      });
      await tx.displayMediaPlaylistItem.create({
        data: {
          playlistId,
          mediaId: dto.mediaId,
          position: (lastPosition._max.position ?? -1) + 1,
        },
      });
      await this.touchPlaylist(tx, playlistId);
      await this.bumpAssignedDisplays(tx, playlistId);
      return this.getPlaylistWithClient(tx, playlistId);
    });
  }

  async removePlaylistItem(playlistId: string, itemId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      await this.assertPlaylistExists(tx, playlistId);
      const removed = await tx.displayMediaPlaylistItem.deleteMany({
        where: { id: itemId, playlistId },
      });
      if (removed.count !== 1) {
        throw new NotFoundException({
          code: "display_media_playlist_item_not_found",
          message: "Item não encontrado nesta playlist.",
        });
      }

      const remaining = await tx.displayMediaPlaylistItem.findMany({
        where: { playlistId },
        orderBy: { position: "asc" },
        select: { id: true },
      });
      await this.replacePositions(
        tx,
        remaining.map((item) => item.id),
      );
      await this.touchPlaylist(tx, playlistId);
      await this.bumpAssignedDisplays(tx, playlistId);
      return this.getPlaylistWithClient(tx, playlistId);
    });
  }

  async reorderPlaylistItems(
    playlistId: string,
    dto: ReorderDisplayMediaPlaylistItemsDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      await this.assertPlaylistExists(tx, playlistId);
      const current = await tx.displayMediaPlaylistItem.findMany({
        where: { playlistId },
        select: { id: true },
      });
      const currentIds = new Set(current.map((item) => item.id));
      if (
        currentIds.size !== dto.itemIds.length ||
        dto.itemIds.some((itemId) => !currentIds.has(itemId))
      ) {
        throw new BadRequestException({
          code: "display_media_playlist_invalid_order",
          message:
            "A nova ordem deve conter todos os itens atuais da playlist exatamente uma vez.",
        });
      }

      await this.replacePositions(tx, dto.itemIds);
      await this.touchPlaylist(tx, playlistId);
      await this.bumpAssignedDisplays(tx, playlistId);
      return this.getPlaylistWithClient(tx, playlistId);
    });
  }

  private async lockPlaylist(
    tx: Prisma.TransactionClient,
    playlistId: string,
  ): Promise<void> {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"display-media-playlist:" + playlistId}, 0))::text`;
  }

  private async assertPlaylistExists(
    tx: Prisma.TransactionClient,
    playlistId: string,
  ): Promise<void> {
    const playlist = await tx.displayMediaPlaylist.findUnique({
      where: { id: playlistId },
      select: { id: true },
    });
    if (!playlist) throw this.playlistNotFound();
  }

  private async replacePositions(
    tx: Prisma.TransactionClient,
    orderedItemIds: string[],
  ): Promise<void> {
    for (const [index, itemId] of orderedItemIds.entries()) {
      await tx.displayMediaPlaylistItem.update({
        where: { id: itemId },
        data: { position: -(index + 1) },
      });
    }
    for (const [index, itemId] of orderedItemIds.entries()) {
      await tx.displayMediaPlaylistItem.update({
        where: { id: itemId },
        data: { position: index },
      });
    }
  }

  private touchPlaylist(tx: Prisma.TransactionClient, playlistId: string) {
    return tx.displayMediaPlaylist.update({
      where: { id: playlistId },
      data: { updatedAt: new Date() },
    });
  }

  private bumpAssignedDisplays(
    tx: Prisma.TransactionClient,
    playlistId: string,
  ) {
    return tx.display.updateMany({
      where: { playlistAssignments: { some: { playlistId } } },
      data: { contentRevision: { increment: 1 } },
    });
  }

  private async getPlaylistWithClient(
    tx: Prisma.TransactionClient,
    playlistId: string,
  ) {
    const playlist = await tx.displayMediaPlaylist.findUniqueOrThrow({
      where: { id: playlistId },
      include: PLAYLIST_INCLUDE,
    });
    return this.toPlaylist(playlist);
  }

  private toPlaylist(
    playlist: Prisma.DisplayMediaPlaylistGetPayload<{
      include: typeof PLAYLIST_INCLUDE;
    }>,
  ) {
    return {
      id: playlist.id,
      title: playlist.title,
      defaultDisplaySeconds: playlist.defaultDisplaySeconds,
      createdAt: playlist.createdAt,
      updatedAt: playlist.updatedAt,
      items: playlist.items.map((item) => ({
        id: item.id,
        position: item.position,
        createdAt: item.createdAt,
        media: this.toMedia(item.media),
      })),
    };
  }

  private toMedia(media: {
    id: string;
    originalName: string;
    type: DisplayMediaType;
    mimeType: string;
    sizeBytes: bigint;
    sha256: string;
    storageKey: string;
    widthPixels: number | null;
    heightPixels: number | null;
    durationSeconds: number | null;
    createdAt: Date;
  }) {
    return {
      ...media,
      sizeBytes: media.sizeBytes.toString(),
    };
  }

  private playlistNotFound(): NotFoundException {
    return new NotFoundException({
      code: "display_media_playlist_not_found",
      message: "Playlist não encontrada.",
    });
  }

  private rethrowPlaylistNotFound(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw this.playlistNotFound();
    }
    throw error;
  }
}
