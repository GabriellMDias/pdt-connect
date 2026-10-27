import { BadRequestException } from "@nestjs/common";
import { DisplayMediaType } from "@prisma/client";
import { DisplayMediaService } from "./display-media.service";

describe("DisplayMediaService", () => {
  let service: DisplayMediaService;
  let prisma: any;
  let tx: any;
  let storage: any;

  const playlistId = "3b7e4a4f-3691-479e-8799-45276bf89d85";
  const mediaId = "12283a49-66dc-499c-b3ad-d26058de4ea2";
  const itemA = "c687fdf6-c8fc-44be-8bbf-f14b251b87e2";
  const itemB = "b2559b00-62bb-43a8-95d4-fd489f82a877";

  const media = {
    id: mediaId,
    originalName: "oferta.png",
    type: "IMAGE",
    mimeType: "image/png",
    sizeBytes: 100n,
    sha256: "a".repeat(64),
    storageKey: `objects/aa/${"a".repeat(64)}.png`,
    widthPixels: null,
    heightPixels: null,
    durationSeconds: null,
    createdAt: new Date("2026-09-05T12:00:00.000Z"),
  };

  const playlist = (items: any[] = []) => ({
    id: playlistId,
    title: "Ofertas da semana",
    defaultDisplaySeconds: 10,
    createdAt: new Date("2026-09-05T12:00:00.000Z"),
    updatedAt: new Date("2026-09-05T12:00:00.000Z"),
    items,
  });

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ lock: "" }]),
      displayMedia: { findUnique: jest.fn() },
      display: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      displayMediaPlaylist: {
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      displayMediaPlaylistItem: {
        aggregate: jest.fn(),
        create: jest.fn(),
        deleteMany: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
    };
    prisma = {
      displayMedia: {
        findUnique: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      displayMediaPlaylist: {
        create: jest.fn(),
        update: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      $transaction: jest.fn(async (input: any) =>
        Array.isArray(input) ? Promise.all(input) : input(tx),
      ),
    };
    storage = {
      persistUpload: jest.fn(),
      discardIncomingUpload: jest.fn(),
      resolveStorageKey: jest.fn(),
    };
    service = new DisplayMediaService(prisma, storage);
  });

  it("reutiliza o cadastro existente quando o hash ja foi enviado", async () => {
    storage.persistUpload.mockResolvedValue(media);
    prisma.displayMedia.findUnique.mockResolvedValue(media);

    const result = await service.upload(
      { path: "incoming" } as any,
      DisplayMediaType.IMAGE,
    );

    expect(result).toMatchObject({ id: mediaId, sizeBytes: "100" });
    expect(prisma.displayMedia.create).not.toHaveBeenCalled();
  });

  it("resolve a mídia persistida para preview autenticado", async () => {
    prisma.displayMedia.findUnique.mockResolvedValue(media);
    storage.resolveStorageKey.mockReturnValue(__filename);

    await expect(service.getMediaFile(mediaId)).resolves.toMatchObject({
      absolutePath: __filename,
      originalName: "oferta.png",
      mimeType: "image/png",
    });
  });

  it("informa arquivo ausente sem remover o item da playlist", async () => {
    prisma.displayMedia.findUnique.mockResolvedValue(media);
    storage.resolveStorageKey.mockReturnValue(
      `${__filename}.missing-media-file`,
    );
    prisma.displayMediaPlaylist.findUnique.mockResolvedValue(
      playlist([{ id: itemA, position: 0, createdAt: new Date(), media }]),
    );

    await expect(service.getMediaFile(mediaId)).rejects.toMatchObject({
      response: { code: "display_media_file_not_found" },
    });
    const result = await service.getPlaylist(playlistId);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].media.id).toBe(mediaId);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.displayMediaPlaylistItem.deleteMany).not.toHaveBeenCalled();
  });

  it("adiciona a midia ao final usando bloqueio transacional", async () => {
    tx.displayMediaPlaylist.findUnique.mockResolvedValue({ id: playlistId });
    tx.displayMedia.findUnique.mockResolvedValue({ id: mediaId });
    tx.displayMediaPlaylistItem.aggregate.mockResolvedValue({
      _max: { position: 2 },
    });
    tx.displayMediaPlaylistItem.create.mockResolvedValue({});
    tx.displayMediaPlaylist.update.mockResolvedValue({});
    tx.displayMediaPlaylist.findUniqueOrThrow.mockResolvedValue(
      playlist([
        {
          id: itemA,
          position: 3,
          createdAt: new Date(),
          media,
        },
      ]),
    );

    const result = await service.addPlaylistItem(playlistId, { mediaId });

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.displayMediaPlaylistItem.create).toHaveBeenCalledWith({
      data: { playlistId, mediaId, position: 3 },
    });
    expect(result.items[0]).toMatchObject({ position: 3 });
    expect(tx.display.updateMany).toHaveBeenCalledWith({
      where: { playlistAssignments: { some: { playlistId } } },
      data: { contentRevision: { increment: 1 } },
    });
  });

  it("reordena em duas fases e exige todos os itens atuais", async () => {
    tx.displayMediaPlaylist.findUnique.mockResolvedValue({ id: playlistId });
    tx.displayMediaPlaylistItem.findMany.mockResolvedValue([
      { id: itemA },
      { id: itemB },
    ]);
    tx.displayMediaPlaylist.update.mockResolvedValue({});
    tx.displayMediaPlaylist.findUniqueOrThrow.mockResolvedValue(playlist([]));

    await service.reorderPlaylistItems(playlistId, {
      itemIds: [itemB, itemA],
    });

    expect(tx.displayMediaPlaylistItem.update.mock.calls).toEqual([
      [{ where: { id: itemB }, data: { position: -1 } }],
      [{ where: { id: itemA }, data: { position: -2 } }],
      [{ where: { id: itemB }, data: { position: 0 } }],
      [{ where: { id: itemA }, data: { position: 1 } }],
    ]);

    tx.displayMediaPlaylistItem.update.mockClear();
    await expect(
      service.reorderPlaylistItems(playlistId, { itemIds: [itemA] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.displayMediaPlaylistItem.update).not.toHaveBeenCalled();
  });

  it("exclui a playlist sem solicitar exclusao do arquivo de midia", async () => {
    tx.displayMediaPlaylist.delete.mockResolvedValue(playlist());

    await expect(service.deletePlaylist(playlistId)).resolves.toMatchObject({
      id: playlistId,
      deleted: true,
    });
    expect(storage).not.toHaveProperty("deleteStoredFile");
  });
});
