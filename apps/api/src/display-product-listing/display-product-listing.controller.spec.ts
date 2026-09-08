import { DisplayProductListingController } from "./display-product-listing.controller";

const LISTING_ID = "10000000-0000-4000-8000-000000000001";
const HASH = "bab8f52f453cc4213dfaa336cf5ee5d8eb6685bb5";

describe("DisplayProductListingController image", () => {
  function createContext(ifNoneMatch?: string) {
    const productImages = {
      getProductImage: jest.fn().mockResolvedValue({
        absolutePath: "C:\\storage\\product.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 123n,
        imageHash: HASH,
        etag: `"${HASH}"`,
        clientCacheSeconds: 3600,
      }),
    };
    const response = {
      status: jest.fn(),
      end: jest.fn(),
      sendFile: jest.fn(
        (
          _path: string,
          _options: unknown,
          callback: (error?: Error) => void,
        ) => callback(),
      ),
    };
    response.status.mockReturnValue(response);
    const controller = new DisplayProductListingController(
      {} as never,
      productImages as never,
    );
    return {
      controller,
      productImages,
      request: { headers: { "if-none-match": ifNoneMatch } },
      response,
    };
  }

  it("serve a imagem com MIME, ETag e cache privado", async () => {
    const { controller, request, response } = createContext();
    const result = await controller.getProductImage(
      LISTING_ID,
      12302,
      request as never,
      response as never,
    );
    expect(result).toBeUndefined();
    expect(response.sendFile).toHaveBeenCalledWith(
      "C:\\storage\\product.jpg",
      {
        headers: {
          "Content-Type": "image/jpeg",
          "Content-Length": "123",
          "Cache-Control": "private, max-age=3600",
          ETag: `"${HASH}"`,
        },
      },
      expect.any(Function),
    );
  });

  it("propaga falha do sendFile sem retornar o ServerResponse para serialização", async () => {
    const { controller, request, response } = createContext();
    response.sendFile.mockImplementation(
      (
        _path: string,
        _options: unknown,
        callback: (error?: Error) => void,
      ) => callback(new Error("falha simulada de leitura")),
    );

    await expect(
      controller.getProductImage(
        LISTING_ID,
        12302,
        request as never,
        response as never,
      ),
    ).rejects.toThrow("falha simulada de leitura");
  });

  it("responde 304 quando o ETag do cliente continua válido", async () => {
    const { controller, request, response } = createContext(`"${HASH}"`);
    await controller.getProductImage(
      LISTING_ID,
      12302,
      request as never,
      response as never,
    );
    expect(response.status).toHaveBeenCalledWith(304);
    expect(response.end).toHaveBeenCalled();
    expect(response.sendFile).not.toHaveBeenCalled();
  });
});
