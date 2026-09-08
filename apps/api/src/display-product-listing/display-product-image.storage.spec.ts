import { mkdtemp, readFile, rm } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import {
  FilesystemDisplayProductImageStorage,
  ProductImageStorageError,
} from "./display-product-image.storage";

const HASH = "bab8f52f453cc4213dfaa336cf5ee5d8eb6685bb5";

describe("FilesystemDisplayProductImageStorage", () => {
  let directory: string;
  let storage: FilesystemDisplayProductImageStorage;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "pdt-product-image-"));
    storage = new FilesystemDisplayProductImageStorage({
      get: (key: string) =>
        key === "PRODUCT_IMAGE_STORAGE_PATH" ? directory : undefined,
    } as never);
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it("persiste a imagem pelo imghash com extensão derivada do MIME real", async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    const result = await storage.persist(HASH, "image/jpeg", jpeg);
    expect(result.storageKey).toBe(`${HASH}.jpg`);
    await expect(readFile(result.absolutePath)).resolves.toEqual(jpeg);
  });

  it("rejeita arquivo vazio", async () => {
    await expect(
      storage.persist(HASH, "image/jpeg", Buffer.alloc(0)),
    ).rejects.toBeInstanceOf(ProductImageStorageError);
  });

  it("rejeita MIME type inesperado", async () => {
    await expect(
      storage.persist(HASH, "image/svg+xml", Buffer.from("<svg/>")),
    ).rejects.toBeInstanceOf(ProductImageStorageError);
  });
});
