import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../db/prisma/prisma.service";
import {
  getBackupWorkPath,
  getStorageLayout,
  getStorageSources,
} from "./storage-layout";
import { measureStorage } from "./storage-inventory";
import { join } from "node:path";

@Injectable()
export class StorageUsageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}
  private cached?: { at: number; value: unknown };
  private running?: Promise<any>;
  private revision = 0;
  invalidate() {
    this.cached = undefined;
    this.revision++;
  }

  usage(): Promise<any> {
    if (this.cached && Date.now() - this.cached.at < 30_000)
      return Promise.resolve(this.cached.value);
    if (this.running) return this.running;
    const revision = this.revision;
    this.running = this.measure()
      .then((value) => {
        if (revision === this.revision) this.cached = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        this.running = undefined;
      });
    return this.running;
  }

  private async measure() {
    const layout = getStorageLayout(this.config);
    const seen = new Set<string>();
    const domains: {
      name: string;
      bytes: string | null;
      files: number | null;
      available: boolean;
    }[] = [];
    let persistent = 0n;
    for (const source of getStorageSources(this.config)) {
      try {
        const result = await measureStorage(source, seen);
        persistent += result.bytes;
        domains.push({
          name: source.domain,
          bytes: result.bytes.toString(),
          files: result.files,
          available: true,
        });
      } catch {
        domains.push({
          name: source.domain,
          bytes: null,
          files: null,
          available: false,
        });
      }
    }
    let temporary: bigint | null = 0n;
    try {
      for (const root of [
        join(layout.media, "incoming"),
        join(layout.uploads, "mobile-updates/tmp"),
        join(layout.uploads, "display-updates/tmp"),
        join(layout.uploads, "managed-incoming"),
      ])
        temporary += (await measureStorage({ root }, seen)).bytes;
      temporary += (
        await measureStorage(
          {
            root: layout.products,
          },
          seen,
          (key) => /(?:^|\/)\.[^/]+\.tmp$/.test(key),
        )
      ).bytes;
    } catch {
      temporary = null;
    }
    let backupArtifacts: bigint | null;
    try {
      backupArtifacts = (await measureStorage({ root: layout.backups }, seen))
        .bytes;
      backupArtifacts += (
        await measureStorage({ root: getBackupWorkPath(this.config) }, seen)
      ).bytes;
    } catch {
      backupArtifacts = null;
    }
    let database: string | null = null;
    try {
      const rows = await this.prisma.$queryRawUnsafe<{ bytes: string }[]>(
        "SELECT pg_database_size(current_database())::text AS bytes",
      );
      if (!/^\d+$/.test(rows[0]?.bytes))
        throw new Error("Invalid database size");
      database = rows[0].bytes;
    } catch {
      /* Do not expose database errors or represent unknown size as zero. */
    }
    let additional: bigint | null = 0n;
    try {
      const { lstat, realpath } = await import("node:fs/promises");
      const extras = JSON.parse(process.env.BACKUP_ADDITIONAL_FILES || "{}");
      if (!extras || Array.isArray(extras) || typeof extras !== "object")
        throw new Error("Invalid extras");
      for (const filename of Object.values(extras)) {
        if (typeof filename !== "string") throw new Error("Invalid file");
        const info = await lstat(filename);
        if (!info.isFile()) throw new Error("Invalid file");
        const canonical = await realpath(filename);
        if (!seen.has(canonical)) {
          seen.add(canonical);
          additional += BigInt(info.size);
        }
      }
    } catch {
      additional = null;
    }
    const measuredFiles = domains.every((domain) => domain.available);
    const reference =
      measuredFiles && database !== null && additional !== null
        ? persistent + BigInt(database) + additional
        : null;
    return {
      measuredAt: new Date().toISOString(),
      mode: layout.mode,
      domains,
      persistentFilesBytes: measuredFiles ? persistent.toString() : null,
      temporaryBytes: temporary?.toString() ?? null,
      localBackupArtifactsBytes: backupArtifacts?.toString() ?? null,
      databaseBytes: database,
      additionalFilesBytes: additional?.toString() ?? null,
      totalOccupiedReferenceBytes:
        reference !== null && temporary !== null && backupArtifacts !== null
          ? (reference + temporary + backupArtifacts).toString()
          : null,
      backup: {
        referenceBytes: reference?.toString() ?? null,
        compressedBytes: null,
        estimateKind: "files-plus-physical-database",
        note: "Referência de planejamento: arquivos permanentes + banco físico + arquivos adicionais. O dump lógico e a compressão alteram o tamanho final. Temporários e backups locais não entram no novo pacote.",
      },
      complete:
        measuredFiles &&
        database !== null &&
        additional !== null &&
        temporary !== null &&
        backupArtifacts !== null,
      consistency: "live-scan",
      cacheSeconds: 30,
    };
  }
}
