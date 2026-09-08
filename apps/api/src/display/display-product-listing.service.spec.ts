import { BadRequestException, ConflictException } from "@nestjs/common";
import { DisplayProductListingStatus, Prisma } from "@prisma/client";
import { DisplayProductListingAssignmentService } from "./display-product-listing.service";

const DISPLAY_ID = "5fc7244a-a902-4b44-86bd-74548841db9b";
const OTHER_DISPLAY_ID = "6fc7244a-a902-4b44-86bd-74548841db9b";
const LISTING_ID = "12283a49-66dc-499c-b3ad-d26058de4ea2";
const ASSIGNMENT_ID = "c687fdf6-c8fc-44be-8bbf-f14b251b87e2";

function assignment(overrides: Record<string, unknown> = {}) {
  return {
    id: ASSIGNMENT_ID,
    displayId: DISPLAY_ID,
    listingId: LISTING_ID,
    position: 0,
    active: true,
    createdAt: new Date("2026-09-06T10:00:00.000Z"),
    updatedAt: new Date("2026-09-06T10:00:00.000Z"),
    listing: {
      id: LISTING_ID,
      storeId: 1,
      description: "Ofertas Gerais",
      status: DisplayProductListingStatus.ACTIVE,
      store: {
        id: 1,
        description: "Loja 1",
        storeName: "Matriz",
        activeStatus: true,
      },
      _count: { products: 12 },
    },
    ...overrides,
  };
}

function createContext() {
  const tx: any = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    display: { findUnique: jest.fn().mockResolvedValue({ id: DISPLAY_ID }) },
    displayProductListing: {
      findUnique: jest.fn().mockResolvedValue({
        id: LISTING_ID,
        status: DisplayProductListingStatus.ACTIVE,
      }),
    },
    displayProductListingAssignment: {
      aggregate: jest.fn().mockResolvedValue({ _max: { position: null } }),
      create: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const prisma: any = {
    display: {
      findUnique: jest.fn().mockResolvedValue({
        id: DISPLAY_ID,
        storeId: 1,
        productListingAssignments: [],
      }),
    },
    displayProductListing: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    displayProductListingItem: { groupBy: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (input: any) => {
      if (Array.isArray(input)) return Promise.all(input);
      return input(tx);
    }),
  };
  return {
    tx,
    prisma,
    service: new DisplayProductListingAssignmentService(prisma),
  };
}

describe("DisplayProductListingAssignmentService", () => {
  it("retorna coleção vazia para Display sem Listagens", async () => {
    const { service, prisma } = createContext();
    await expect(service.list(DISPLAY_ID)).resolves.toEqual({
      displayId: DISPLAY_ID,
      displayStoreId: 1,
      items: [],
    });
    expect(prisma.displayProductListingItem.groupBy).not.toHaveBeenCalled();
  });

  it("lista vínculos, situação atual e Destaques em uma consulta agregada", async () => {
    const { service, prisma } = createContext();
    prisma.display.findUnique.mockResolvedValue({
      id: DISPLAY_ID,
      storeId: 2,
      productListingAssignments: [
        assignment({
          listing: {
            ...assignment().listing,
            status: DisplayProductListingStatus.INACTIVE,
          },
        }),
      ],
    });
    prisma.displayProductListingItem.groupBy.mockResolvedValue([
      { listingId: LISTING_ID, _count: { _all: 3 } },
    ]);

    await expect(service.list(DISPLAY_ID)).resolves.toMatchObject({
      displayStoreId: 2,
      items: [
        {
          active: true,
          listing: {
            status: DisplayProductListingStatus.INACTIVE,
            productCount: 12,
            highlightCount: 3,
          },
        },
      ],
    });
  });

  it("vincula uma Listagem ativa na próxima posição sem alterar revisão", async () => {
    const { service, tx } = createContext();
    tx.displayProductListingAssignment.aggregate.mockResolvedValue({
      _max: { position: 2 },
    });

    await service.create(DISPLAY_ID, { listingId: LISTING_ID, active: true });
    expect(tx.displayProductListingAssignment.create).toHaveBeenCalledWith({
      data: {
        displayId: DISPLAY_ID,
        listingId: LISTING_ID,
        position: 3,
        active: true,
      },
    });
    expect(tx.display.update).toBeUndefined();
  });

  it("permite a mesma Listagem em Displays diferentes", async () => {
    const { service, tx } = createContext();
    await service.create(DISPLAY_ID, { listingId: LISTING_ID });
    await service.create(OTHER_DISPLAY_ID, { listingId: LISTING_ID });
    expect(tx.displayProductListingAssignment.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({ displayId: DISPLAY_ID }),
      }),
    );
    expect(tx.displayProductListingAssignment.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({ displayId: OTHER_DISPLAY_ID }),
      }),
    );
  });

  it("impede vínculo duplicado", async () => {
    const { service, tx } = createContext();
    tx.displayProductListingAssignment.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("duplicate", {
        code: "P2002",
        clientVersion: "7.3.0",
      }),
    );
    await expect(
      service.create(DISPLAY_ID, { listingId: LISTING_ID }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("não permite criar vínculo novo com Listagem inativa", async () => {
    const { service, tx } = createContext();
    tx.displayProductListing.findUnique.mockResolvedValue({
      id: LISTING_ID,
      status: DisplayProductListingStatus.INACTIVE,
    });
    await expect(
      service.create(DISPLAY_ID, { listingId: LISTING_ID }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.displayProductListingAssignment.create).not.toHaveBeenCalled();
  });

  it("ativa e desativa somente o vínculo solicitado", async () => {
    const { service, tx } = createContext();
    await service.toggle(DISPLAY_ID, ASSIGNMENT_ID, { active: false });
    expect(tx.displayProductListingAssignment.updateMany).toHaveBeenCalledWith({
      where: { id: ASSIGNMENT_ID, displayId: DISPLAY_ID },
      data: { active: false },
    });
  });

  it("remove somente a associação e compacta a ordem", async () => {
    const { service, tx } = createContext();
    const remainingId = "d687fdf6-c8fc-44be-8bbf-f14b251b87e3";
    tx.displayProductListingAssignment.findMany.mockResolvedValue([
      { id: remainingId },
    ]);

    await service.remove(DISPLAY_ID, ASSIGNMENT_ID);
    expect(tx.displayProductListingAssignment.deleteMany).toHaveBeenCalledWith({
      where: { id: ASSIGNMENT_ID, displayId: DISPLAY_ID },
    });
    expect(tx.displayProductListingAssignment.update).toHaveBeenNthCalledWith(
      1,
      { where: { id: remainingId }, data: { position: -1 } },
    );
    expect(tx.displayProductListingAssignment.update).toHaveBeenNthCalledWith(
      2,
      { where: { id: remainingId }, data: { position: 0 } },
    );
    expect(tx.displayProductListing.deleteMany).toBeUndefined();
  });

  it("reordena todas as associações em duas fases", async () => {
    const { service, tx } = createContext();
    const secondId = "d687fdf6-c8fc-44be-8bbf-f14b251b87e3";
    tx.displayProductListingAssignment.findMany.mockResolvedValue([
      { id: ASSIGNMENT_ID },
      { id: secondId },
    ]);

    await service.reorder(DISPLAY_ID, {
      assignmentIds: [secondId, ASSIGNMENT_ID],
    });
    expect(tx.displayProductListingAssignment.update).toHaveBeenCalledTimes(4);
    expect(tx.displayProductListingAssignment.update).toHaveBeenLastCalledWith({
      where: { id: ASSIGNMENT_ID },
      data: { position: 1 },
    });
  });

  it("rejeita uma ordem parcial ou com IDs estranhos", async () => {
    const { service, tx } = createContext();
    tx.displayProductListingAssignment.findMany.mockResolvedValue([
      { id: ASSIGNMENT_ID },
      { id: "d687fdf6-c8fc-44be-8bbf-f14b251b87e3" },
    ]);
    await expect(
      service.reorder(DISPLAY_ID, { assignmentIds: [ASSIGNMENT_ID] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("pagina somente Listagens ativas ainda não vinculadas", async () => {
    const { service, prisma } = createContext();
    prisma.displayProductListing.findMany.mockResolvedValue([
      assignment().listing,
    ]);
    prisma.displayProductListing.count.mockResolvedValue(1);

    await expect(
      service.listAvailable(DISPLAY_ID, {
        description: "ofertas",
        page: 2,
        pageSize: 10,
      }),
    ).resolves.toMatchObject({ total: 1, page: 2, pageSize: 10 });
    expect(prisma.displayProductListing.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: DisplayProductListingStatus.ACTIVE,
          displayAssignments: { none: { displayId: DISPLAY_ID } },
        }),
        skip: 10,
        take: 10,
      }),
    );
  });
});
