import { lstat, readdir, realpath } from "node:fs/promises";
import { join } from "node:path";
import type { StorageSource } from "./storage-layout";

export type InventoryFile = {
  key: string;
  absolute: string;
  size: number;
  mtimeMs: number;
  ino: number;
};

export async function* walkStorage(
  source: Pick<StorageSource, "root" | "exclude">,
  prefix = "",
): AsyncGenerator<InventoryFile> {
  const directory = join(source.root, prefix);
  let info;
  try {
    info = await lstat(directory);
  } catch (error: any) {
    if (error.code === "ENOENT" && !prefix) return;
    throw error;
  }
  if (!info.isDirectory() || info.isSymbolicLink())
    throw new Error("Raiz de arquivos inválida ou contém links.");
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const key = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (source.exclude?.(key)) continue;
    const absolute = join(source.root, key);
    const file = await lstat(absolute);
    if (file.isSymbolicLink())
      throw new Error("Links não são permitidos nas raízes de arquivos.");
    if (file.isDirectory()) yield* walkStorage(source, key);
    else if (file.isFile())
      yield {
        key,
        absolute,
        size: file.size,
        mtimeMs: file.mtimeMs,
        ino: file.ino,
      };
    else throw new Error("Tipo de arquivo não suportado no armazenamento.");
  }
}

export async function measureStorage(
  source: Pick<StorageSource, "root" | "exclude">,
  seen = new Set<string>(),
  includeFile: (key: string) => boolean = () => true,
) {
  let bytes = 0n;
  let files = 0;
  for await (const file of walkStorage(source)) {
    if (!includeFile(file.key)) continue;
    const canonical = await realpath(file.absolute);
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    bytes += BigInt(file.size);
    files++;
  }
  return { bytes, files };
}
