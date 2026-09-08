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
  });
});
