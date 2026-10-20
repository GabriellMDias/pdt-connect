import { Test } from "@nestjs/testing";
import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { MulterModule } from "@nestjs/platform-express";
import request = require("supertest");
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  readdir,
  rm,
  symlink,
} from "node:fs/promises";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { StorageFilesController } from "./storage-files.controller";
import { StorageFilesService } from "./storage-files.service";
import { StorageUsageService } from "./storage-usage.service";
import { managedUploadOptions } from "./storage-upload";
import { getStorageSources } from "./storage-layout";
import { measureStorage } from "./storage-inventory";
import { PrismaService } from "../db/prisma/prisma.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

describe("Private storage files HTTP and filesystem", () => {
  let app: INestApplication;
  let root: string;
  let storage: string;
  let config: ConfigService;
  let codes: string[];
  const invalidate = jest.fn();
  const put = async (key: string, value = "synthetic") => {
    const path = join(storage, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, value);
  };
  const client = () => request(app.getHttpServer());
  const auth = "Bearer synthetic";
  const all = ["consultar", "enviar", "baixar", "editar", "excluir"].map(
    (value) => `storage:${value}`,
  );
  const upload = (name = "arquivo.txt", data = "conteúdo") =>
    client()
      .post("/storage/files/general")
      .set("Authorization", auth)
      .attach("file", Buffer.from(data), name);

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "pdt-file-manager-"));
    storage = join(root, "data");
    config = new ConfigService({
      PDT_STORAGE_PATH: storage,
      STORAGE_FILE_MAX_BYTES: "1024",
    });
    const module = await Test.createTestingModule({
      imports: [MulterModule.register(managedUploadOptions(config))],
      controllers: [StorageFilesController],
      providers: [
        StorageFilesService,
        { provide: ConfigService, useValue: config },
        { provide: StorageUsageService, useValue: { invalidate } },
        {
          provide: PrismaService,
          useValue: {
            userPermission: {
              findMany: async ({ where }) =>
                codes
                  .filter((code) => where.permission.code.in.includes(code))
                  .map((code) => ({ permission: { code } })),
            },
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context) {
          const req = context.switchToHttp().getRequest();
          if (req.headers.authorization !== auth)
            throw new UnauthorizedException();
          req.user = { id: 17 };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });
  beforeEach(async () => {
    codes = [...all];
    invalidate.mockClear();
    await rm(storage, { recursive: true, force: true });
    await mkdir(storage);
  });
  afterAll(async () => {
    await app?.close();
    await rm(root, { recursive: true, force: true });
  });

  it("enforces authentication and separate permissions on every operation", async () => {
    await client().get("/storage/files").expect(401);
    codes = ["codeJobs:consultar"];
    await client().get("/storage/files").set("Authorization", auth).expect(403);
    codes = ["storage:consultar"];
    await client()
      .get("/storage/files/config")
      .set("Authorization", auth)
      .expect(200)
      .expect(({ body }) => expect(body.maxUploadBytes).toBe(1024));
    await client()
      .get("/storage/files/content")
      .query({ area: "sped", key: "test.txt" })
      .set("Authorization", auth)
      .expect(403);
    await upload().expect(403);
    await client()
      .patch("/storage/files/general")
      .set("Authorization", auth)
      .send({ key: "x", name: "x" })
      .expect(403);
    await client()
      .delete("/storage/files/general")
      .query({ key: "x" })
      .set("Authorization", auth)
      .expect(403);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("lists sorted folders/files with server pagination, search and no absolute paths", async () => {
    await put("sped/z.txt");
    await put("sped/a.txt");
    await put("sped/folder/child.txt");
    const first = await client()
      .get("/storage/files")
      .query({ area: "sped", pageSize: 2 })
      .set("Authorization", auth)
      .expect(200);
    expect(first.body.items.map((item) => item.name)).toEqual([
      "folder",
      "a.txt",
    ]);
    expect(first.body.total).toBe(3);
    expect(first.body.pages).toBe(2);
    expect(first.text).not.toContain(storage.replaceAll("\\", "\\\\"));
    const second = await client()
      .get("/storage/files")
      .query({ area: "sped", pageSize: 2, page: 2 })
      .set("Authorization", auth)
      .expect(200);
    expect(second.body.items.map((item) => item.name)).toEqual(["z.txt"]);
    expect(second.body.items[0].canManage).toBe(false);
    const nested = await client()
      .get("/storage/files")
      .query({ area: "sped", path: "folder", q: "CHILD" })
      .set("Authorization", auth)
      .expect(200);
    expect(nested.body.items[0].key).toBe("folder/child.txt");
    await client()
      .get("/storage/files")
      .query({ pageSize: 101 })
      .set("Authorization", auth)
      .expect(400);
    await client()
      .get("/storage/files")
      .query({ area: "not-a-domain" })
      .set("Authorization", auth)
      .expect(400);
  });

  it("rejects traversal, links and access to excluded incoming/backup paths", async () => {
    await put("uploads/backups/private.dump");
    await put("display-media/incoming/upload.tmp");
    await put("uploads/mobile-updates/android/test.apk");
    await put("uploads/managed-incoming/tmp");
    await put("uploads/managed/hidden.txt");
    await put("sped/.secret");
    await writeFile(join(root, "outside.txt"), "outside");
    await symlink(root, join(storage, "sped", "link"), "junction");
    for (const [area, key] of [
      ["sped", "../outside.txt"],
      ["sped", "link/outside.txt"],
      ["sped", ".secret"],
      ["sped", "C:\\test"],
      ["extra-uploads", "backups/private.dump"],
      ["extra-uploads", "mobile-updates/android/test.apk"],
      ["extra-uploads", "managed/hidden.txt"],
      ["extra-uploads", "managed-incoming/tmp"],
      ["display-media", "incoming/upload.tmp"],
    ]) {
      await client()
        .get("/storage/files/content")
        .query({ area, key })
        .set("Authorization", auth)
        .expect(400);
    }
    const listed = await client()
      .get("/storage/files")
      .query({ area: "sped" })
      .set("Authorization", auth)
      .expect(200);
    expect(listed.body.items).toEqual([]);
    const apk = await client()
      .get("/storage/files/content")
      .query({ area: "mobile-releases", key: "test.apk" })
      .set("Authorization", auth)
      .expect(200);
    expect(apk.body.toString()).toBe("synthetic");
  });

  it("uploads duplicates without overwriting, preserves Unicode and streams attachment bytes", async () => {
    const a = await upload("ação.txt", "primeiro").expect(201);
    const b = await upload("ação.txt", "segundo").expect(201);
    expect(a.body.name).toBe("ação.txt");
    expect(a.body.key).not.toBe(b.body.key);
    const list = await client()
      .get("/storage/files")
      .set("Authorization", auth)
      .expect(200);
    expect(list.body.items).toHaveLength(2);
    expect(
      list.body.items.every(
        (entry) => entry.name === "ação.txt" && entry.canManage,
      ),
    ).toBe(true);
    const downloaded = await client()
      .get("/storage/files/content")
      .query({ area: "managed", key: a.body.key })
      .set("Authorization", auth)
      .expect(200);
    expect(downloaded.body.toString()).toBe("primeiro");
    expect(downloaded.headers["content-disposition"]).toContain(
      "a%C3%A7%C3%A3o.txt",
    );
    expect(downloaded.headers["cache-control"]).toContain("no-store");
    expect(downloaded.headers["x-content-type-options"]).toBe("nosniff");
    expect(await readdir(join(storage, "uploads/managed-incoming"))).toEqual(
      [],
    );
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it("cleans empty/oversized/unexpected multipart uploads and refuses reserved filenames", async () => {
    await upload("empty.txt", "").expect(400);
    await upload("large.txt", "x".repeat(1025)).expect(413);
    await upload(".env").expect(400);
    await upload("CON.txt").expect(400);
    await client()
      .post("/storage/files/general")
      .set("Authorization", auth)
      .attach("wrong", Buffer.from("x"), "x.txt")
      .expect(400);
    await client()
      .post("/storage/files/general")
      .set("Authorization", auth)
      .field("extra", "x")
      .attach("file", Buffer.from("x"), "x.txt")
      .expect(400);
    expect(await readdir(join(storage, "uploads/managed-incoming"))).toEqual(
      [],
    );
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("renames/deletes only managed files and keeps them covered by backup inventory", async () => {
    const result = await upload().expect(201);
    const renamed = await client()
      .patch("/storage/files/general")
      .set("Authorization", auth)
      .send({ key: result.body.key, name: "novo.txt" })
      .expect(200);
    expect(
      await readFile(
        join(storage, "uploads/managed", renamed.body.key),
        "utf8",
      ),
    ).toBe("conteúdo");
    await put("uploads/managed-incoming/in-progress", "not ready");
    const source = getStorageSources(config).find(
      (item) => item.domain === "extra-uploads",
    )!;
    const measured = await measureStorage(source, new Set());
    expect(measured.files).toBe(1);
    expect(measured.bytes).toBe(BigInt(Buffer.byteLength("conteúdo")));
    await put("sped/original.txt");
    await client()
      .delete("/storage/files/general")
      .query({ key: "../sped/original.txt" })
      .set("Authorization", auth)
      .expect(400);
    await client()
      .patch("/storage/files/general")
      .set("Authorization", auth)
      .send({ key: renamed.body.key, name: "../bad" })
      .expect(400);
    await client()
      .delete("/storage/files/general")
      .query({ key: renamed.body.key })
      .set("Authorization", auth)
      .expect(200);
    expect(await readFile(join(storage, "sped/original.txt"), "utf8")).toBe(
      "synthetic",
    );
    await client()
      .get("/storage/files/content")
      .query({ area: "managed", key: renamed.body.key })
      .set("Authorization", auth)
      .expect(404);
  });
});
