import { DisplayContentService } from "./display-content.service";

describe("DisplayContentService", () => {
  const displayId = "5fc7244a-a902-4b44-86bd-74548841db9b";
  const mediaId = "12283a49-66dc-499c-b3ad-d26058de4ea2";
  const principal = {
    type: "display" as const,
    displayId,
    deviceId: "118fcaf8-49ab-451e-9a3f-af38f35ae24e",
    deviceIdentifier: "tv-test",
    credentialVersion: 1,
  };
  let prisma: any;
  let storage: any;
  let productSnapshots: any;
  let productImages: any;
  let service: DisplayContentService;

  beforeEach(() => {
    prisma = {
      display: { findFirst: jest.fn() },
      displayMedia: { findFirst: jest.fn() },
    };
    storage = { resolveStorageKey: jest.fn() };
    productSnapshots = {
      getDisplaySnapshot: jest.fn().mockResolvedValue({
        revision: "products-revision",
        generatedAt: "2026-09-06T12:00:00.000Z",
        listings: [],
      }),
    };
    productImages = { getProductImageForStore: jest.fn() };
    service = new DisplayContentService(
      prisma,
      storage,
      productSnapshots,
      productImages,
    );
  });

  it("responde rapidamente quando a revisão ACTIVE já é a atual", async () => {
    prisma.display.findFirst.mockResolvedValue({
      id: displayId,
      contentRevision: 5,
      timeZone: "America/Sao_Paulo",
      playlistAssignments: [],
    });

    await expect(service.getManifest(principal, "5")).resolves.toMatchObject({
      displayId,
      revision: 5,
      timeZone: "America/Sao_Paulo",
      upToDate: true,
      serverTime: expect.any(String),
    });
  });

  it("entrega playlist ordenada com agenda e metadados de download", async () => {
    prisma.display.findFirst.mockResolvedValue({
      id: displayId,
      contentRevision: 6,
      timeZone: "America/Sao_Paulo",
      playlistAssignments: [
        {
          id: "c687fdf6-c8fc-44be-8bbf-f14b251b87e2",
          position: 0,
          active: true,
          scheduleType: "WEEKLY",
          specificStartLocal: null,
          specificEndLocal: null,
          weekdays: [1, 3, 5],
          dailyStartTime: "08:00",
          dailyEndTime: "18:00",
          validFromLocalDate: null,
          validUntilLocalDate: null,
          playlist: {
            id: "3b7e4a4f-3691-479e-8799-45276bf89d85",
            title: "Ofertas",
            defaultDisplaySeconds: 10,
            items: [
              {
                id: "b2559b00-62bb-43a8-95d4-fd489f82a877",
                position: 0,
                media: {
                  id: mediaId,
                  originalName: "oferta.png",
                  type: "IMAGE",
                  mimeType: "image/png",
                  sizeBytes: 100n,
                  sha256: "a".repeat(64),
                  storageKey: `objects/aa/${"a".repeat(64)}.png`,
                  widthPixels: 1920,
                  heightPixels: 1080,
                  durationSeconds: null,
                  createdAt: new Date(),
                },
              },
            ],
          },
        },
      ],
    });

    const result = await service.getManifest(principal);
    expect(result).toMatchObject({
      revision: 6,
      upToDate: false,
      playlists: [
        {
          order: 0,
          schedule: { type: "WEEKLY", weekdays: [1, 3, 5] },
          items: [
            {
              media: {
                id: mediaId,
                sizeBytes: 100,
                sha256: "a".repeat(64),
                downloadUrl: `/displays/content/media/${mediaId}`,
              },
            },
          ],
        },
      ],
    });
  });

  it("entrega uma nova revisão vazia quando a última associação foi removida", async () => {
    prisma.display.findFirst
      .mockResolvedValueOnce({
        id: displayId,
        contentRevision: 13,
        timeZone: "America/Sao_Paulo",
      })
      .mockResolvedValueOnce({
        id: displayId,
        contentRevision: 13,
        timeZone: "America/Sao_Paulo",
        playlistAssignments: [],
      });

    await expect(service.getManifest(principal, "12")).resolves.toMatchObject({
      displayId,
      revision: 13,
      upToDate: false,
      playlists: [],
    });
  });

  it("entrega novo snapshot de produtos mesmo com revisão de mídia igual", async () => {
    const productListings = [
      {
        id: "10000000-0000-4000-8000-000000000001",
        assignmentId: "20000000-0000-4000-8000-000000000001",
        order: 0,
        active: true,
        products: [],
      },
    ];
    productSnapshots.getDisplaySnapshot.mockResolvedValue({
      revision: "new-products-revision",
      generatedAt: "2026-09-06T12:00:00.000Z",
      listings: productListings,
    });
    prisma.display.findFirst.mockResolvedValue({
      id: displayId,
      contentRevision: 5,
      timeZone: "America/Sao_Paulo",
      playlistAssignments: [],
    });

    await expect(
      service.getManifest(principal, "5", "old-products-revision"),
    ).resolves.toMatchObject({
      revision: 5,
      productsRevision: "new-products-revision",
      productListings,
      upToDate: false,
    });
  });

  it("mantém a sincronização de mídia disponível quando o VRMaster falha", async () => {
    productSnapshots.getDisplaySnapshot.mockRejectedValue(
      new Error("VRMaster indisponível"),
    );
    prisma.display.findFirst.mockResolvedValue({
      id: displayId,
      contentRevision: 5,
      timeZone: "America/Sao_Paulo",
      playlistAssignments: [],
    });

    await expect(service.getManifest(principal)).resolves.toMatchObject({
      revision: 5,
      productsRevision: null,
      productsAvailable: false,
      productListings: null,
      playlists: [],
    });
  });

  it("não reinstala a ACTIVE de mídia a cada ciclo enquanto produtos estão indisponíveis", async () => {
    productSnapshots.getDisplaySnapshot.mockRejectedValue(
      new Error("VRMaster indisponível"),
    );
    prisma.display.findFirst.mockResolvedValue({
      id: displayId,
      contentRevision: 5,
      timeZone: "America/Sao_Paulo",
      playlistAssignments: [],
    });

    await expect(
      service.getManifest(principal, "5", "products-local-revision"),
    ).resolves.toMatchObject({
      revision: 5,
      productsRevision: null,
      productsAvailable: false,
      upToDate: true,
    });
  });
});
