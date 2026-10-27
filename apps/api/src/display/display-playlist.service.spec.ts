import { DisplayPlaylistService } from "./display-playlist.service";

describe("DisplayPlaylistService", () => {
  const displayId = "5fc7244a-a902-4b44-86bd-74548841db9b";
  const assignmentId = "c687fdf6-c8fc-44be-8bbf-f14b251b87e2";
  let prisma: any;
  let tx: any;
  let service: DisplayPlaylistService;

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      display: {
        findUnique: jest.fn().mockResolvedValue({ id: displayId }),
        update: jest.fn().mockResolvedValue({}),
      },
      displayMediaPlaylistAssignment: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest.fn().mockResolvedValue({ _max: { position: 1 } }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    prisma = {
      $transaction: jest.fn((operation: (client: any) => unknown) =>
        operation(tx),
      ),
      display: {
        findUnique: jest.fn().mockResolvedValue({
          id: displayId,
          configurationRevision: 8,
          contentRevision: 13,
          locationState: "SP",
          locationCityCode: 3550308,
          locationCityName: "São Paulo",
          timeZone: "America/Sao_Paulo",
          playlistAssignments: [],
        }),
      },
    };
    service = new DisplayPlaylistService(prisma);
  });

  it("remove a última associação, incrementa a revisão e retorna a coleção vazia", async () => {
    const result = await service.remove(displayId, assignmentId);

    expect(tx.displayMediaPlaylistAssignment.deleteMany).toHaveBeenCalledWith({
      where: { id: assignmentId, displayId },
    });
    expect(tx.display.update).toHaveBeenCalledWith({
      where: { id: displayId },
      data: {
        configurationRevision: { increment: 1 },
        contentRevision: { increment: 1 },
      },
    });
    expect(result).toMatchObject({ contentRevision: 13, items: [] });
    expect(tx.displayMediaPlaylistAssignment.aggregate).not.toHaveBeenCalled();
  });

  it("desvincula uma playlist quando ainda existe outra associação", async () => {
    const remainingId = "b2559b00-62bb-43a8-95d4-fd489f82a877";
    tx.displayMediaPlaylistAssignment.findMany.mockResolvedValue([
      { id: remainingId },
    ]);

    await service.remove(displayId, assignmentId);

    expect(tx.displayMediaPlaylistAssignment.update.mock.calls).toEqual([
      [{ where: { id: remainingId }, data: { position: 2 } }],
      [{ where: { id: remainingId }, data: { position: 0 } }],
    ]);
    expect(tx.display.update).toHaveBeenCalledTimes(1);
  });

  it("reordena acima da maior posição existente, mesmo com lacunas", async () => {
    const otherId = "b2559b00-62bb-43a8-95d4-fd489f82a877";
    tx.displayMediaPlaylistAssignment.findMany.mockResolvedValue([
      { id: assignmentId },
      { id: otherId },
    ]);
    tx.displayMediaPlaylistAssignment.aggregate.mockResolvedValue({
      _max: { position: 17 },
    });

    await service.reorder(displayId, {
      assignmentIds: [otherId, assignmentId],
    });

    expect(tx.displayMediaPlaylistAssignment.aggregate).toHaveBeenCalledWith({
      where: { id: { in: [otherId, assignmentId] } },
      _max: { position: true },
    });
    expect(tx.displayMediaPlaylistAssignment.update.mock.calls).toEqual([
      [{ where: { id: otherId }, data: { position: 18 } }],
      [{ where: { id: assignmentId }, data: { position: 19 } }],
      [{ where: { id: otherId }, data: { position: 0 } }],
      [{ where: { id: assignmentId }, data: { position: 1 } }],
    ]);
  });
});
