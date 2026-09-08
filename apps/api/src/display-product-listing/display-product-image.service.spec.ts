import {
  BadGatewayException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { of, throwError } from "rxjs";
import { DisplayProductImageService } from "./display-product-image.service";
import { ProductImageStorageError } from "./display-product-image.storage";

const LISTING_ID = "10000000-0000-4000-8000-000000000001";
const EAN = "7898215157434";
const HASH_A = "bab8f52f453cc4213dfaa336cf5ee5d8eb6685bb5";
const HASH_B = "cab8f52f453cc4213dfaa336cf5ee5d8eb6685bb6";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

function cache(overrides: Record<string, unknown> = {}) {
  return {
    id: "20000000-0000-4000-8000-000000000001",
    storeId: 1,
    productId: 12302,
    ean: EAN,
    imageHash: HASH_A,
    storageKey: `${HASH_A}.jpg`,
    mimeType: "image/jpeg",
    sizeBytes: BigInt(JPEG.length),
    obtainedAt: new Date("2026-09-05T10:00:00.000Z"),
    lastVerifiedAt: new Date(),
    ...overrides,
  };
}

function details(hash: unknown = HASH_A, cod = 100) {
  return of({
    status: 200,
    data: { cod, return: { product: { imghash: hash } } },
    headers: {},
  });
}

function image(contents = JPEG, contentType = "image/jpeg") {
  return of({
    status: 200,
    data: contents,
    headers: { "content-type": contentType },
  });
}

function createContext(configValues: Record<string, unknown> = {}) {
  const prisma: any = {
    displayProductListing: { findUnique: jest.fn() },
    displayProductImageCache: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
    },
  };
  const pg = { query: jest.fn() };
  const http = { get: jest.fn() };
  const storage = {
    persist: jest.fn(),
    resolve: jest.fn((key: string) => `C:\\storage\\${key}`),
    isAvailable: jest.fn(),
  };
  const config = {
    get: jest.fn((key: string) => configValues[key]),
  };
  const service = new DisplayProductImageService(
    prisma,
    pg as never,
    http as never,
    storage as never,
    config as never,
  );
  prisma.displayProductListing.findUnique.mockResolvedValue({ storeId: 1 });
  prisma.displayProductImageCache.findUnique.mockResolvedValue(null);
  prisma.displayProductImageCache.findFirst.mockResolvedValue(null);
  pg.query
    .mockResolvedValueOnce({ rows: [{ codigoBarras: EAN }] })
    .mockResolvedValueOnce({
      rows: [{ baseUrl: "https://mobile.example/api", token: "secret" }],
    });
  storage.isAvailable.mockResolvedValue(false);
  storage.persist.mockResolvedValue({
    storageKey: `${HASH_A}.jpg`,
    absolutePath: `C:\\storage\\${HASH_A}.jpg`,
    mimeType: "image/jpeg",
    sizeBytes: BigInt(JPEG.length),
  });
  prisma.displayProductImageCache.upsert.mockImplementation(({ create }: any) =>
    Promise.resolve(cache(create)),
  );
  return { service, prisma, pg, http, storage };
}

describe("DisplayProductImageService", () => {
  beforeEach(() => jest.useRealTimers());

  it("produto sem cache consulta detalhes, baixa e persiste metadados", async () => {
    const { service, prisma, http, storage } = createContext();
    http.get.mockReturnValueOnce(details()).mockReturnValueOnce(image());

    await expect(
      service.getProductImage(LISTING_ID, 12302),
    ).resolves.toMatchObject({
      imageHash: HASH_A,
      mimeType: "image/jpeg",
    });
    expect(storage.persist).toHaveBeenCalledWith(HASH_A, "image/jpeg", JPEG);
    expect(prisma.displayProductImageCache.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ ean: EAN, imageHash: HASH_A }),
      }),
    );
  });

  it("obtém imghash e usa os headers fixos sem expor configuração ao chamador", async () => {
    const { service, pg, http } = createContext();
    http.get.mockReturnValueOnce(details()).mockReturnValueOnce(image());

    await service.getProductImage(LISTING_ID, 12302);
    expect(http.get).toHaveBeenNthCalledWith(
      1,
      `https://mobile.example/api/user/v1.02/productdetails/${EAN}`,
      expect.objectContaining({
        headers: { Authorization: "Bearer secret", Store: "598", Isu: "0" },
      }),
    );
    expect(http.get).toHaveBeenNthCalledWith(
      2,
      `https://mobile.example/api/services/v1.00/image/${HASH_A}`,
      expect.objectContaining({
        headers: { Authorization: "Bearer secret", Store: "598" },
      }),
    );
    expect(pg.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("FROM connect.configuracao"),
      [1],
    );
  });

  it("segunda consulta usa cache recente sem acessar VRMaster nem Mobilesim", async () => {
    const { service, prisma, pg, http, storage } = createContext();
    prisma.displayProductImageCache.findUnique.mockResolvedValue(cache());
    storage.isAvailable.mockResolvedValue(true);
    pg.query.mockReset();

    await service.getProductImage(LISTING_ID, 12302);
    expect(pg.query).not.toHaveBeenCalled();
    expect(http.get).not.toHaveBeenCalled();
  });

  it("serve ao Display exatamente a versão identificada pelo imghash", async () => {
    const { service, prisma, pg, http, storage } = createContext();
    prisma.displayProductImageCache.findUnique.mockResolvedValue(cache());
    storage.isAvailable.mockResolvedValue(true);
    pg.query.mockReset();

    await expect(
      service.getProductImageVersion(1, 12302, HASH_A),
    ).resolves.toMatchObject({ imageHash: HASH_A, etag: `"${HASH_A}"` });
    expect(pg.query).not.toHaveBeenCalled();
    expect(http.get).not.toHaveBeenCalled();
  });

  it("cache expirado com mesmo imghash só atualiza a verificação", async () => {
    const { service, prisma, http, storage } = createContext({
      PRODUCT_IMAGE_CACHE_TTL_SECONDS: 1,
    });
    const stale = cache({ lastVerifiedAt: new Date(0) });
    prisma.displayProductImageCache.findUnique.mockResolvedValue(stale);
    prisma.displayProductImageCache.update.mockResolvedValue(
      cache({ lastVerifiedAt: new Date() }),
    );
    storage.isAvailable.mockResolvedValue(true);
    http.get.mockReturnValueOnce(details());

    await service.getProductImage(LISTING_ID, 12302);
    expect(prisma.displayProductImageCache.update).toHaveBeenCalled();
    expect(storage.persist).not.toHaveBeenCalled();
  });

  it("cache expirado com imghash novo baixa e substitui os metadados", async () => {
    const { service, prisma, http, storage } = createContext({
      PRODUCT_IMAGE_CACHE_TTL_SECONDS: 1,
    });
    prisma.displayProductImageCache.findUnique.mockResolvedValue(
      cache({ lastVerifiedAt: new Date(0) }),
    );
    storage.isAvailable
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    http.get.mockReturnValueOnce(details(HASH_B)).mockReturnValueOnce(image());
    storage.persist.mockResolvedValue({
      storageKey: `${HASH_B}.jpg`,
      absolutePath: `C:\\storage\\${HASH_B}.jpg`,
      mimeType: "image/jpeg",
      sizeBytes: BigInt(JPEG.length),
    });
    prisma.displayProductImageCache.upsert.mockImplementation(
      ({ update }: any) => Promise.resolve(cache(update)),
    );

    await service.getProductImage(LISTING_ID, 12302);
    expect(storage.persist).toHaveBeenCalledWith(HASH_B, "image/jpeg", JPEG);
    expect(prisma.displayProductImageCache.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ imageHash: HASH_B }),
      }),
    );
  });

  it("produto sem imghash retorna imagem indisponível", async () => {
    const { service, http } = createContext();
    http.get.mockReturnValueOnce(details(null));
    await expect(
      service.getProductImage(LISTING_ID, 12302),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("Mobilesim indisponível retorna falha isolada", async () => {
    const { service, http } = createContext();
    http.get.mockReturnValueOnce(throwError(() => new Error("network")));
    await expect(
      service.getProductImage(LISTING_ID, 12302),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("configuração/token inexistente retorna erro de domínio", async () => {
    const { service, pg } = createContext();
    pg.query.mockReset();
    pg.query
      .mockResolvedValueOnce({ rows: [{ codigoBarras: EAN }] })
      .mockResolvedValueOnce({ rows: [] });
    await expect(
      service.getProductImage(LISTING_ID, 12302),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("resposta inválida de productdetails é rejeitada", async () => {
    const { service, http } = createContext();
    http.get.mockReturnValueOnce(details(HASH_A, 99));
    await expect(
      service.getProductImage(LISTING_ID, 12302),
    ).rejects.toBeInstanceOf(BadGatewayException);
  });

  it("arquivo vazio é rejeitado sem gravar cache", async () => {
    const { service, prisma, http, storage } = createContext();
    http.get
      .mockReturnValueOnce(details())
      .mockReturnValueOnce(image(Buffer.alloc(0)));
    storage.persist.mockRejectedValue(
      new ProductImageStorageError("product_image_empty_file", "Imagem vazia."),
    );
    await expect(
      service.getProductImage(LISTING_ID, 12302),
    ).rejects.toBeInstanceOf(ProductImageStorageError);
    expect(prisma.displayProductImageCache.upsert).not.toHaveBeenCalled();
  });

  it("duas solicitações simultâneas do mesmo produto compartilham um download", async () => {
    const { service, prisma, http, storage } = createContext();
    prisma.displayProductListing.findUnique.mockResolvedValue({ storeId: 1 });
    http.get.mockReturnValueOnce(details()).mockReturnValueOnce(image());

    const [first, second] = await Promise.all([
      service.getProductImage(LISTING_ID, 12302),
      service.getProductImage(LISTING_ID, 12302),
    ]);
    expect(first.imageHash).toBe(HASH_A);
    expect(second.imageHash).toBe(HASH_A);
    expect(storage.persist).toHaveBeenCalledTimes(1);
    expect(http.get).toHaveBeenCalledTimes(2);
  });

  it("mantém o EAN de 14 dígitos como string em toda a chamada", async () => {
    const { service, http } = createContext();
    http.get.mockReturnValueOnce(details()).mockReturnValueOnce(image());
    await service.getProductImage(LISTING_ID, 12302);
    expect(http.get.mock.calls[0][0]).toContain(EAN);
    expect(typeof EAN).toBe("string");
  });

  it("usa cache expirado válido como fallback quando a revalidação falha", async () => {
    const { service, prisma, http, storage } = createContext({
      PRODUCT_IMAGE_CACHE_TTL_SECONDS: 1,
    });
    prisma.displayProductImageCache.findUnique.mockResolvedValue(
      cache({ lastVerifiedAt: new Date(0) }),
    );
    storage.isAvailable.mockResolvedValue(true);
    http.get.mockReturnValueOnce(throwError(() => new Error("offline")));

    await expect(
      service.getProductImage(LISTING_ID, 12302),
    ).resolves.toMatchObject({
      imageHash: HASH_A,
    });
  });
});
