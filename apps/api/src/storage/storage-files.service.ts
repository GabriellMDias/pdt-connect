import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { constants } from "node:fs";
import {
  link,
  lstat,
  mkdir,
  open,
  readdir,
  realpath,
  rename,
  unlink,
} from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import {
  getStorageLayout,
  getStorageSources,
  pathInside,
  StorageSource,
} from "./storage-layout";
import { StorageUsageService } from "./storage-usage.service";

export type FileArea =
  | "managed"
  | ReturnType<typeof getStorageSources>[number]["domain"];
export const FILE_AREAS = [
  "managed",
  "sped",
  "display-media",
  "product-images",
  "mobile-releases",
  "display-releases",
  "extra-uploads",
] as const;
const MANAGED_KEY = /^[a-f0-9-]{36}--(.+)$/i;

export function safeFileName(name: string) {
  const normalized = String(name ?? "")
    .normalize("NFC")
    .trim();
  if (
    !normalized ||
    normalized.length > 160 ||
    Buffer.byteLength(normalized) > 180 ||
    normalized.startsWith(".") ||
    /[\\/:<>"|?*\x00-\x1f\x7f]/.test(normalized) ||
    /[. ]$/.test(normalized) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(normalized)
  )
    throw new BadRequestException(
      "Nome de arquivo inválido. Use até 160 caracteres, sem caminhos ou caracteres reservados.",
    );
  return normalized;
}

function safeKey(input: string, empty = false) {
  if (!input && empty) return "";
  if (
    typeof input !== "string" ||
    input.length > 1024 ||
    input
      .split("/")
      .some(
        (part) =>
          !part ||
          part.startsWith(".") ||
          part === ".." ||
          /[\\:\x00-\x1f\x7f]/.test(part),
      )
  )
    throw new BadRequestException("Caminho de arquivo inválido.");
  return input;
}

@Injectable()
export class StorageFilesService {
  constructor(
    private readonly config: ConfigService,
    private readonly usage: StorageUsageService,
  ) {}

  capabilities() {
    const limit = Number(
      this.config.get<string>("STORAGE_FILE_MAX_BYTES") || 104_857_600,
    );
    return {
      areas: FILE_AREAS,
      centralized: getStorageLayout(this.config).mode === "centralized",
      maxUploadBytes:
        Number.isSafeInteger(limit) && limit > 0 ? limit : 104_857_600,
    };
  }

  private source(area: string): StorageSource {
    if (!(FILE_AREAS as readonly string[]).includes(area))
      throw new BadRequestException("Área de armazenamento inválida.");
    const layout = getStorageLayout(this.config);
    if (area === "managed")
      return { domain: "extra-uploads", root: join(layout.uploads, "managed") };
    const source = getStorageSources(this.config).find(
      (item) => item.domain === area,
    )!;
    if (area !== "extra-uploads") return source;
    return {
      ...source,
      exclude: (key) =>
        source.exclude?.(key) ||
        ["managed", "managed-incoming"].includes(key.split("/")[0]),
    };
  }

  private async target(area: string, key: string, empty = false) {
    const source = this.source(area);
    safeKey(key, empty);
    const parts = key ? key.split("/") : [];
    for (let index = 1; index <= parts.length; index++)
      if (source.exclude?.(parts.slice(0, index).join("/")))
        throw new BadRequestException(
          "Este caminho não está disponível na gestão de arquivos.",
        );
    const absolute = resolve(source.root, key);
    if (!pathInside(source.root, absolute))
      throw new BadRequestException("Caminho inválido.");
    try {
      // Check the root and EVERY descendant, never follow links supplied through disk entries.
      for (let index = 0; index <= parts.length; index++) {
        const component = join(source.root, ...parts.slice(0, index));
        const info = await lstat(component);
        if (
          info.isSymbolicLink() ||
          (index < parts.length && !info.isDirectory())
        )
          throw new BadRequestException(
            "Links ou caminhos inválidos não são permitidos.",
          );
      }
      const canonicalRoot = await realpath(source.root);
      const canonicalTarget = await realpath(absolute);
      if (!pathInside(canonicalRoot, canonicalTarget))
        throw new BadRequestException("Caminho inválido.");
      return { absolute, source, info: await lstat(absolute) };
    } catch (error: any) {
      if (error.code === "ENOENT")
        throw new NotFoundException("Arquivo ou pasta não encontrado.");
      if (error instanceof BadRequestException) throw error;
      throw new ConflictException(
        "Não foi possível acessar o arquivo ou pasta.",
      );
    }
  }

  async list(area: string, key = "", query = "", page = 1, pageSize = 50) {
    this.source(area);
    safeKey(key, true);
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100 ||
      query.length > 160
    )
      throw new BadRequestException("Paginação ou pesquisa inválida.");
    let folder;
    try {
      folder = await this.target(area, key, true);
    } catch (error) {
      if (!key && error instanceof NotFoundException)
        return {
          area,
          path: key,
          items: [],
          page: 1,
          pageSize,
          total: 0,
          pages: 1,
        };
      throw error;
    }
    if (!folder.info.isDirectory())
      throw new BadRequestException("Selecione uma pasta para navegar.");
    const entries: { key: string; name: string; kind: "directory" | "file" }[] =
      [];
    for (const entry of await readdir(folder.absolute, {
      withFileTypes: true,
    })) {
      const childKey = key ? `${key}/${entry.name}` : entry.name;
      if (
        entry.name.startsWith(".") ||
        entry.isSymbolicLink() ||
        folder.source.exclude?.(childKey) ||
        (!entry.isFile() && !entry.isDirectory())
      )
        continue;
      const managedName =
        area === "managed" ? MANAGED_KEY.exec(entry.name)?.[1] : undefined;
      if (area === "managed" && (!managedName || !entry.isFile())) continue;
      const name = managedName || entry.name;
      if (
        query &&
        !name
          .toLocaleLowerCase("pt-BR")
          .includes(query.toLocaleLowerCase("pt-BR"))
      )
        continue;
      entries.push({
        key: childKey,
        name,
        kind: entry.isDirectory() ? "directory" : "file",
      });
    }
    entries.sort(
      (a, b) =>
        (a.kind === b.kind ? 0 : a.kind === "directory" ? -1 : 1) ||
        a.name.localeCompare(b.name, "pt-BR") ||
        a.key.localeCompare(b.key),
    );
    const pages = Math.max(1, Math.ceil(entries.length / pageSize));
    const actualPage = Math.min(page, pages);
    const items = await Promise.all(
      entries
        .slice((actualPage - 1) * pageSize, actualPage * pageSize)
        .map(async (entry) => {
          try {
            const file = await this.target(area, entry.key);
            return {
              ...entry,
              sizeBytes: file.info.isFile() ? String(file.info.size) : null,
              modifiedAt: file.info.mtime.toISOString(),
              canManage: area === "managed" && file.info.isFile(),
            };
          } catch (error) {
            if (error instanceof NotFoundException) return null;
            throw error;
          }
        }),
    );
    return {
      area,
      path: key,
      items: items.filter(Boolean),
      page: actualPage,
      pageSize,
      total: entries.length,
      pages,
    };
  }

  async download(area: string, key: string) {
    const file = await this.target(area, key);
    if (!file.info.isFile())
      throw new BadRequestException("Selecione um arquivo.");
    const handle = await open(
      file.absolute,
      constants.O_RDONLY | (constants.O_NOFOLLOW || 0),
    );
    const info = await handle.stat();
    if (!info.isFile()) {
      await handle.close();
      throw new BadRequestException("Arquivo inválido.");
    }
    const name =
      area === "managed" ? MANAGED_KEY.exec(basename(key))?.[1] : basename(key);
    if (!name) {
      await handle.close();
      throw new BadRequestException("Arquivo geral inválido.");
    }
    return { handle, name, size: info.size };
  }

  private assertCentralized() {
    if (getStorageLayout(this.config).mode !== "centralized")
      throw new ConflictException(
        "Ative o armazenamento central antes de enviar ou gerenciar arquivos gerais.",
      );
  }

  async upload(file: Express.Multer.File | undefined) {
    this.assertCentralized();
    if (!file) throw new BadRequestException("Selecione um arquivo.");
    try {
      const name = safeFileName(file.originalname);
      const root = this.source("managed").root;
      await mkdir(root, { recursive: true, mode: 0o700 });
      await this.target("managed", "", true);
      const incoming = join(
        getStorageLayout(this.config).uploads,
        "managed-incoming",
      );
      if (!pathInside(incoming, resolve(file.path)))
        throw new BadRequestException("Upload fora da área temporária.");
      const info = await lstat(file.path);
      if (
        !info.isFile() ||
        info.size === 0 ||
        info.size > this.capabilities().maxUploadBytes
      )
        throw new BadRequestException(
          "Arquivo vazio ou maior que o limite de upload.",
        );
      const key = `${randomUUID()}--${name}`;
      await rename(file.path, join(root, key));
      this.usage.invalidate();
      return { key, name, sizeBytes: String(info.size), area: "managed" };
    } finally {
      const incoming = join(
        getStorageLayout(this.config).uploads,
        "managed-incoming",
      );
      if (file.path && pathInside(incoming, resolve(file.path)))
        await unlink(file.path).catch(() => undefined);
    }
  }

  async rename(key: string, name: string) {
    this.assertCentralized();
    safeFileName(name);
    const file = await this.target("managed", key);
    const match = MANAGED_KEY.exec(key);
    if (!match || key.includes("/") || !file.info.isFile())
      throw new BadRequestException(
        "Somente arquivos gerais podem ser renomeados.",
      );
    const newKey = `${key.slice(0, 36)}--${safeFileName(name)}`;
    if (newKey === key) return { key, name: safeFileName(name) };
    const output = join(file.source.root, newKey);
    try {
      await link(file.absolute, output);
    } catch {
      throw new ConflictException(
        "Não foi possível renomear o arquivo. Atualize a lista e tente novamente.",
      );
    }
    try {
      await unlink(file.absolute);
    } catch {
      await unlink(output).catch(() => undefined);
      throw new ConflictException(
        "O arquivo mudou durante a renomeação. Atualize a lista.",
      );
    }
    this.usage.invalidate();
    return { key: newKey, name: safeFileName(name) };
  }

  async delete(key: string) {
    this.assertCentralized();
    if (!MANAGED_KEY.test(key) || key.includes("/"))
      throw new BadRequestException(
        "Somente arquivos gerais podem ser excluídos.",
      );
    const file = await this.target("managed", key);
    if (!file.info.isFile()) throw new BadRequestException("Arquivo inválido.");
    await unlink(file.absolute);
    this.usage.invalidate();
    return { deleted: true };
  }
}
