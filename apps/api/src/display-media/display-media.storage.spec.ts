import { BadRequestException } from "@nestjs/common";
import { DisplayMediaType } from "@prisma/client";
import { createHash, randomUUID } from "crypto";
import { existsSync } from "fs";
import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { FilesystemDisplayMediaStorage } from "./display-media.storage";

describe("FilesystemDisplayMediaStorage", () => {
  let rootPath: string;
  let storage: FilesystemDisplayMediaStorage;

  beforeEach(async () => {
    rootPath = await mkdtemp(join(tmpdir(), "pdt-display-media-"));
    const config = {
      get: jest.fn((key: string) => {
        if (key === "DISPLAY_MEDIA_STORAGE_PATH") return rootPath;
        if (key === "DISPLAY_MEDIA_IMAGE_MAX_BYTES") return "1024";
        if (key === "DISPLAY_MEDIA_VIDEO_MAX_BYTES") return "2048";
        return undefined;
      }),
    };
    storage = new FilesystemDisplayMediaStorage(config as any);
  });

  afterEach(async () => {
    await rm(rootPath, { recursive: true, force: true });
  });

  async function uploadedFile(
    originalName: string,
    mimeType: string,
    contents: Buffer,
  ): Promise<Express.Multer.File> {
    const path = join(rootPath, `${randomUUID()}.upload`);
    await writeFile(path, contents);
    return {
      fieldname: "file",
      originalname: originalName,
      encoding: "7bit",
      mimetype: mimeType,
      size: contents.length,
      destination: rootPath,
      filename: path.split(/[\\/]/).pop()!,
      path,
      buffer: Buffer.alloc(0),
      stream: null as any,
    };
  }

  const validPng = () =>
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from("pdt-display-test"),
    ]);

  it("persiste pelo SHA-256 e reaproveita o mesmo arquivo fisico", async () => {
    const contents = validPng();
    const expectedHash = createHash("sha256").update(contents).digest("hex");
    const firstUpload = await uploadedFile("Oferta.PNG", "image/png", contents);
    const first = await storage.persistUpload(
      firstUpload,
      DisplayMediaType.IMAGE,
    );

    expect(first).toMatchObject({
      originalName: "Oferta.PNG",
      type: "IMAGE",
      mimeType: "image/png",
      sizeBytes: BigInt(contents.length),
      sha256: expectedHash,
      storageKey: `objects/${expectedHash.slice(0, 2)}/${expectedHash}.png`,
    });
    expect(existsSync(storage.resolveStorageKey(first.storageKey))).toBe(true);
    expect(existsSync(firstUpload.path)).toBe(false);

    const secondUpload = await uploadedFile(
      "outra-oferta.png",
      "image/png",
      contents,
    );
    const second = await storage.persistUpload(
      secondUpload,
      DisplayMediaType.IMAGE,
    );

    expect(second.storageKey).toBe(first.storageKey);
    expect(existsSync(secondUpload.path)).toBe(false);
  });

  it("aceita video MP4 quando MIME, extensao e assinatura correspondem", async () => {
    const contents = Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x18]),
      Buffer.from("ftypisom", "ascii"),
      Buffer.from("pdt-display-video-test", "ascii"),
    ]);
    const file = await uploadedFile("campanha.mp4", "video/mp4", contents);

    const stored = await storage.persistUpload(file, DisplayMediaType.VIDEO);

    expect(stored).toMatchObject({
      originalName: "campanha.mp4",
      type: "VIDEO",
      mimeType: "video/mp4",
      sizeBytes: BigInt(contents.length),
    });
    expect(stored.storageKey).toMatch(
      /^objects\/[a-f0-9]{2}\/[a-f0-9]{64}\.mp4$/,
    );
  });

  it.each([
    ["arquivo.txt", "text/plain", validPng(), "unsupported_mime_type"],
    ["arquivo.jpg", "image/png", validPng(), "invalid_extension"],
    ["arquivo.png", "image/png", Buffer.from("nao-e-png"), "invalid_signature"],
    ["arquivo.png", "image/png", Buffer.alloc(0), "empty_file"],
    [
      "arquivo.png",
      "image/png",
      Buffer.concat([validPng(), Buffer.alloc(1024)]),
      "file_too_large",
    ],
  ])(
    "rejeita upload invalido: %s (%s)",
    async (name, mimeType, contents, expectedCode) => {
      const file = await uploadedFile(name, mimeType, contents);

      await expect(
        storage.persistUpload(file, DisplayMediaType.IMAGE),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: `display_media_${expectedCode}`,
        }),
      });
      await storage.discardIncomingUpload(file);
      expect(existsSync(file.path)).toBe(false);
    },
  );

  it("impede resolver uma chave fora da area de objetos", () => {
    expect(() => storage.resolveStorageKey("../../segredo.txt")).toThrow(
      BadRequestException,
    );
  });
});
