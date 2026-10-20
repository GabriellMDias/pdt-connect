import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID, createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  statfs,
  writeFile,
} from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { PrismaService } from "../db/prisma/prisma.service";
import {
  getStorageSources,
  getBackupWorkPath,
  getStorageLayout,
  pathInside,
  StorageSource,
} from "../storage/storage-layout";
import { BackupCoordinationService } from "./backup-coordination.service";
import {
  BACKUP_DOMAINS,
  BackupDomain,
  installationId,
  positiveLimit,
  readBackupKey,
  recoveryEnvironment,
} from "./backup-config";
import {
  BackupEntry,
  BackupManifest,
  hashFile,
  safeArchivePath,
  writeEncryptedArchive,
} from "./backup-archive";

type Source = StorageSource;
type Reference = {
  domain: BackupDomain;
  key: string;
  size: number;
  hash?: string;
};

const inside = pathInside;

@Injectable()
export class FullBackupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly coordination: BackupCoordinationService,
  ) {}

  async readiness() {
    try {
      installationId();
      await readBackupKey();
      return {
        ready: true,
        message: "Backup completo criptografado configurado.",
      };
    } catch {
      return {
        ready: false,
        message:
          "Configure BACKUP_INSTALLATION_ID e BACKUP_ENCRYPTION_KEY_FILE no servidor antes de executar o backup completo.",
      };
    }
  }

  async create(
    createDump: (
      directory: string,
    ) => Promise<{ file: string; dumpVersion: string }>,
  ) {
    const id = installationId();
    const key = await readBackupKey();
    const backupId = randomUUID();
    const work = getBackupWorkPath(this.config);
    await mkdir(work, { recursive: true, mode: 0o700 });
    const workspace = await mkdtemp(join(work, "generation-"));
    const stage = join(workspace, "stage");
    await mkdir(stage, { mode: 0o700 });
    try {
      const manifest = await this.coordination.withExclusive(async () => {
        const startedAt = new Date().toISOString();
        const sources = getStorageSources(this.config);
        for (const source of sources)
          if (inside(source.root, work) && source.domain !== "extra-uploads")
            throw new Error(
              "BACKUP_WORK_PATH não pode ficar dentro de uma raiz de arquivos persistentes.",
            );
        const references = await this.references();
        const discovered: { path: string; source: string; size: number }[] = [];
        for (const source of sources) await this.walk(source, "", discovered);
        const additional = this.additionalFiles();
        const keyPath = await realpath(process.env.BACKUP_ENCRYPTION_KEY_FILE!);
        const storage = getStorageLayout(this.config);
        if (storage.root && pathInside(storage.root, keyPath))
          throw new Error(
            "Guarde a chave de backup fora da raiz central de armazenamento.",
          );
        const keyInfo = await lstat(keyPath);
        for (const [name, filename] of Object.entries(additional)) {
          const info = await lstat(filename);
          if (
            !info.isFile() ||
            (await realpath(filename)) === keyPath ||
            (info.ino === keyInfo.ino && info.dev === keyInfo.dev)
          )
            throw new Error(
              "Arquivo adicional inválido ou corresponde à chave de backup.",
            );
          discovered.push({
            path: `files/server-config/${safeArchivePath(name)}`,
            source: filename,
            size: info.size,
          });
        }
        // Reject accidental nesting/aliases: one physical object must belong to one domain.
        const physical = new Set<string>();
        const names = new Set<string>();
        const maxBytes = positiveLimit(process.env.BACKUP_MAX_BYTES, 1024 ** 4);
        let total = 0;
        for (const file of discovered) {
          safeArchivePath(file.path);
          const canonical = await realpath(file.source);
          if (physical.has(canonical) || names.has(file.path.toLowerCase()))
            throw new Error(
              "Raízes sobrepostas ou caminhos duplicados no backup.",
            );
          const info = await lstat(file.source);
          if (
            canonical === keyPath ||
            (info.ino === keyInfo.ino && info.dev === keyInfo.dev)
          )
            throw new Error(
              "A chave de backup deve ficar fora das raízes de arquivos.",
            );
          physical.add(canonical);
          names.add(file.path.toLowerCase());
          total += file.size;
        }
        if (total > maxBytes || discovered.length > 99_998)
          throw new Error(
            "Inventário excede os limites de backup configurados.",
          );
        const disk = await statfs(work);
        if (disk.bavail * disk.bsize < total * 2 + 64 * 1024 ** 2)
          throw new Error(
            "Espaço livre insuficiente para preparar o backup completo.",
          );
        const files: BackupEntry[] = [];
        for (const file of discovered)
          files.push(
            await this.capture(file.source, file.path, stage, file.size),
          );
        const inventory = new Map(files.map((file) => [file.path, file]));
        for (const reference of references) {
          if (
            !Number.isSafeInteger(reference.size) ||
            reference.size < 0 ||
            (reference.hash !== undefined &&
              !/^[a-fA-F0-9]{64}$/.test(reference.hash))
          )
            throw new Error("Metadados de tamanho ou hash inválidos no banco.");
          const file = inventory.get(
            `files/${reference.domain}/${safeArchivePath(reference.key)}`,
          );
          if (
            !file ||
            file.size !== reference.size ||
            (reference.hash && file.sha256 !== reference.hash.toLowerCase())
          )
            throw new Error(
              `Backup incompleto: arquivo ausente ou divergente no domínio ${reference.domain}. Confira os metadados e arquivos no servidor.`,
            );
        }
        await mkdir(join(stage, "database"), { mode: 0o700 });
        const dump = await createDump(join(stage, "database"));
        if (resolve(dump.file) !== resolve(stage, "database/main.dump"))
          throw new Error("Caminho do dump inválido.");
        files.push({
          path: "database/main.dump",
          size: (await lstat(dump.file)).size,
          sha256: await hashFile(dump.file),
        });
        const environment = Buffer.from(
          JSON.stringify(recoveryEnvironment(), null, 2),
        );
        await mkdir(join(stage, "runtime"), { mode: 0o700 });
        await writeFile(join(stage, "runtime/environment.json"), environment, {
          flag: "wx",
          mode: 0o600,
        });
        files.push({
          path: "runtime/environment.json",
          size: environment.length,
          sha256: createHash("sha256").update(environment).digest("hex"),
        });
        if (files.reduce((sum, file) => sum + file.size, 0) > maxBytes)
          throw new Error("Banco e arquivos excedem BACKUP_MAX_BYTES.");
        const [version] = await this.prisma.$queryRawUnsafe<
          { version: string }[]
        >("SHOW server_version");
        // SHOW uses the setting name as the column name.
        const serverVersion =
          (version as any)?.server_version ?? version?.version ?? "unknown";
        const migrations = await this.prisma.$queryRawUnsafe<
          { migration_name: string }[]
        >(
          'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name',
        );
        const app = JSON.parse(
          await readFile(resolve(__dirname, "../../package.json"), "utf8"),
        );
        return {
          formatVersion: 1,
          installationId: id,
          backupId,
          startedAt,
          completedAt: new Date().toISOString(),
          consistency: "coordinated-maintenance",
          applicationVersion: app.version,
          applicationCommit: /^[a-f0-9]{40,64}$/i.test(
            process.env.PDT_BUILD_COMMIT || "",
          )
            ? process.env.PDT_BUILD_COMMIT
            : null,
          database: {
            name: decodeURIComponent(
              new URL(process.env.DATABASE_URL!).pathname.slice(1),
            ),
            serverVersion,
            dumpVersion: dump.dumpVersion,
            migrations: migrations.map((row) => row.migration_name),
          },
          domains: BACKUP_DOMAINS.map((name) => {
            const domainFiles = files.filter((file) =>
              file.path.startsWith(`files/${name}/`),
            );
            return {
              name,
              files: domainFiles.length,
              bytes: domainFiles.reduce((sum, file) => sum + file.size, 0),
              references: references.filter((ref) => ref.domain === name)
                .length,
            };
          }),
          files,
        } satisfies BackupManifest;
      });
      const archive = join(workspace, `pdt-${id}-${backupId}.pdtbackup`);
      await writeEncryptedArchive(stage, manifest, archive, key);
      await rm(stage, { recursive: true });
      return {
        archive,
        manifest,
        cleanup: () => rm(workspace, { recursive: true, force: true }),
      };
    } catch (error) {
      await rm(workspace, { recursive: true, force: true });
      throw error;
    } finally {
      key.fill(0);
    }
  }

  private additionalFiles(): Record<string, string> {
    let input: unknown;
    try {
      input = JSON.parse(process.env.BACKUP_ADDITIONAL_FILES || "{}");
    } catch {
      throw new Error(
        "BACKUP_ADDITIONAL_FILES deve ser um objeto JSON válido.",
      );
    }
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw new Error("BACKUP_ADDITIONAL_FILES deve ser um objeto JSON.");
    for (const [name, filename] of Object.entries(input))
      if (
        !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(name) ||
        typeof filename !== "string" ||
        !isAbsolute(filename)
      )
        throw new Error(
          "Arquivo adicional deve ter nome simples e caminho absoluto.",
        );
    return input as Record<string, string>;
  }

  private async walk(
    source: Source,
    prefix: string,
    output: { path: string; source: string; size: number }[],
  ) {
    const directory = join(source.root, prefix);
    try {
      const info = await lstat(directory);
      if (!info.isDirectory())
        throw new Error("Raiz de armazenamento inválida ou contém links.");
    } catch (error: any) {
      if (error.code === "ENOENT" && !prefix) return;
      throw error;
    }
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const key = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (source.exclude?.(key)) continue;
      safeArchivePath(key);
      if (entry.isSymbolicLink())
        throw new Error(
          "Links simbólicos não são aceitos nas raízes de backup.",
        );
      if (entry.isDirectory()) await this.walk(source, key, output);
      else if (entry.isFile())
        output.push({
          path: `files/${source.domain}/${key}`,
          source: join(source.root, key),
          size: (await lstat(join(source.root, key))).size,
        });
      else throw new Error("Tipo de arquivo não suportado no backup.");
    }
  }

  private async capture(
    source: string,
    path: string,
    root: string,
    size: number,
  ): Promise<BackupEntry> {
    const before = await lstat(source);
    if (!before.isFile() || before.size !== size)
      throw new Error("Arquivo foi alterado durante a preparação do backup.");
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true, mode: 0o700 });
    const hash = createHash("sha256");
    let copied = 0;
    const hashing = new Transform({
      transform(chunk, _encoding, callback) {
        copied += chunk.length;
        hash.update(chunk);
        callback(
          copied > size ? new Error("Arquivo cresceu durante o backup.") : null,
          chunk,
        );
      },
    });
    await pipeline(
      createReadStream(source),
      hashing,
      createWriteStream(target, { flags: "wx", mode: 0o600 }),
    );
    const after = await lstat(source);
    if (
      copied !== size ||
      after.mtimeMs !== before.mtimeMs ||
      after.ino !== before.ino
    )
      throw new Error("Arquivo foi alterado durante a preparação do backup.");
    return { path, size, sha256: hash.digest("hex") };
  }

  private async references(): Promise<Reference[]> {
    const [sped, media, images, releases] = await Promise.all([
      this.prisma.arquivoAnalise.findMany({
        select: {
          caminhoRelativo: true,
          arquivoNomeArmazenado: true,
          tamanhoBytes: true,
          hashSha256: true,
        },
      }),
      this.prisma.displayMedia.findMany({
        select: { storageKey: true, sizeBytes: true, sha256: true },
      }),
      this.prisma.displayProductImageCache.findMany({
        select: { storageKey: true, sizeBytes: true },
      }),
      this.prisma.mobileAppRelease.findMany({
        select: {
          product: true,
          storagePath: true,
          fileSizeBytes: true,
          sha256: true,
        },
      }),
    ]);
    const result: Reference[] = [];
    for (const file of sped) {
      if (
        !(file.caminhoRelativo || file.arquivoNomeArmazenado) ||
        file.tamanhoBytes == null ||
        !file.hashSha256
      )
        throw new Error(
          "SPED legado sem metadados suficientes. Reconcilie os arquivos antes de gerar um backup completo.",
        );
      result.push({
        domain: "sped",
        key: (file.caminhoRelativo || file.arquivoNomeArmazenado)!.replace(
          /\\/g,
          "/",
        ),
        size: file.tamanhoBytes,
        hash: file.hashSha256,
      });
    }
    result.push(
      ...media.map((file) => ({
        domain: "display-media" as const,
        key: file.storageKey,
        size: Number(file.sizeBytes),
        hash: file.sha256,
      })),
    );
    result.push(
      ...images.map((file) => ({
        domain: "product-images" as const,
        key: file.storageKey,
        size: Number(file.sizeBytes),
      })),
    );
    for (const file of releases) {
      const namespace =
        file.product === "PDT_DISPLAY" ? "display-updates" : "mobile-updates";
      const prefix = `${namespace}/android/`;
      if (!file.storagePath.startsWith(prefix))
        throw new Error("APK com caminho de armazenamento inválido.");
      result.push({
        domain:
          file.product === "PDT_DISPLAY"
            ? "display-releases"
            : "mobile-releases",
        key: file.storagePath.slice(prefix.length),
        size: Number(file.fileSizeBytes),
        hash: file.sha256,
      });
    }
    return result;
  }
}
