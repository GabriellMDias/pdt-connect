import { config as loadEnv } from "dotenv";
import { createReadStream, createWriteStream } from "node:fs";
import {
  lstat,
  mkdir,
  readFile,
  realpath,
  rm,
  statfs,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { hashFile, safeArchivePath } from "../backup/backup-archive";
import {
  getStorageLayout,
  pathInside,
  StorageConfigReader,
} from "./storage-layout";
import { InventoryFile, walkStorage } from "./storage-inventory";

export async function migrateStorage(
  destination: string,
  config: StorageConfigReader,
  copy: boolean,
  uploadsSource?: string,
) {
  const target = resolve(destination);
  const legacy = getStorageLayout({
    get: <T>(key: string) =>
      key === "PDT_STORAGE_PATH" ? undefined : config.get<T>(key),
  });
  if (uploadsSource) {
    legacy.uploads = resolve(uploadsSource);
    legacy.backups = join(legacy.uploads, "backups");
  }
  if (pathInside(legacy.products, legacy.media))
    throw new Error("A raiz de produtos não pode conter a raiz de mídias.");
  const sources = [
    { root: legacy.sped, destination: "sped" },
    {
      root: legacy.media,
      destination: "display-media",
      exclude: (key: string) =>
        pathInside(legacy.products, resolve(legacy.media, key)),
    },
    { root: legacy.products, destination: "product-images" },
    {
      root: legacy.uploads,
      destination: "uploads",
      exclude: (key: string) => key === "backups" || key.startsWith("backups/"),
    },
    { root: legacy.backups, destination: "backups" },
  ];
  const parent = await realpath(dirname(target));
  const actualTarget = join(parent, basename(target));
  for (const source of sources) {
    let canonical = resolve(source.root);
    try {
      canonical = await realpath(source.root);
    } catch (error: any) {
      if (error.code !== "ENOENT") throw error;
    }
    if (
      pathInside(canonical, actualTarget) ||
      pathInside(actualTarget, canonical)
    )
      throw new Error(
        "O destino precisa ser independente das pastas de origem.",
      );
  }
  try {
    await lstat(target);
    throw new Error(
      "O destino já existe. Escolha uma pasta nova; nenhum arquivo será sobrescrito.",
    );
  } catch (error: any) {
    if (error.code !== "ENOENT") throw error;
  }
  const files: { file: InventoryFile; key: string }[] = [];
  const seen = new Set<string>();
  const names = new Set<string>();
  let bytes = 0n;
  for (const source of sources) {
    for await (const file of walkStorage(source)) {
      const canonical = await realpath(file.absolute);
      if (seen.has(canonical))
        throw new Error(
          "Pastas de origem sobrepostas. Revise a configuração antes de migrar.",
        );
      seen.add(canonical);
      const key = safeArchivePath(`${source.destination}/${file.key}`);
      if (names.has(key.toLowerCase()))
        throw new Error(
          "Nomes duplicados incompatíveis com o armazenamento de destino.",
        );
      names.add(key.toLowerCase());
      files.push({ file, key });
      bytes += BigInt(file.size);
    }
  }
  if (!copy)
    return {
      mode: "plan",
      files: files.length,
      bytes: bytes.toString(),
      sourcePreserved: true,
    };
  const disk = await statfs(parent);
  if (BigInt(disk.bavail) * BigInt(disk.bsize) < bytes + 64n * 1024n ** 2n)
    throw new Error("Espaço livre insuficiente para copiar os arquivos.");
  await mkdir(target, { mode: 0o700 });
  try {
    await writeFile(
      join(target, ".pdt-storage-state.json"),
      JSON.stringify({ version: 1, state: "copying" }),
      { flag: "wx", mode: 0o600 },
    );
    const copied: { key: string; sha256: string; size: number }[] = [];
    for (const { file, key } of files) {
      const before = await lstat(file.absolute);
      if (
        !before.isFile() ||
        before.size !== file.size ||
        before.mtimeMs !== file.mtimeMs ||
        before.ino !== file.ino
      )
        throw new Error(
          "Arquivo de origem alterado. Pare a API antes de migrar.",
        );
      const output = join(target, key);
      await mkdir(dirname(output), { recursive: true, mode: 0o700 });
      await pipeline(
        createReadStream(file.absolute),
        createWriteStream(output, { flags: "wx", mode: 0o600 }),
      );
      const sourceHash = await hashFile(file.absolute);
      if ((await hashFile(output)) !== sourceHash)
        throw new Error("A cópia não confere com a origem.");
      const after = await lstat(file.absolute);
      if (
        after.size !== before.size ||
        after.mtimeMs !== before.mtimeMs ||
        after.ino !== before.ino
      )
        throw new Error("Arquivo alterado durante a migração.");
      copied.push({ key, sha256: sourceHash, size: file.size });
    }
    // Detect additions/deletions as well as modifications made during the copy.
    const afterFiles = new Set<string>();
    for (const source of sources)
      for await (const file of walkStorage(source))
        afterFiles.add(await realpath(file.absolute));
    if (
      afterFiles.size !== seen.size ||
      [...seen].some((name) => !afterFiles.has(name))
    )
      throw new Error("O inventário de origem mudou durante a migração.");
    const originals = new Map(files.map((item) => [item.key, item]));
    for (const entry of copied) {
      const original = originals.get(entry.key)!;
      if ((await hashFile(original.file.absolute)) !== entry.sha256)
        throw new Error("Arquivo de origem mudou antes do fim da migração.");
    }
    for (const folder of [
      "sped",
      "display-media",
      "product-images",
      "uploads",
      "backups",
    ])
      await mkdir(join(target, folder), { recursive: true, mode: 0o700 });
    await writeFile(
      join(target, ".pdt-storage-inventory.json"),
      JSON.stringify({ version: 1, files: copied }),
      { flag: "wx", mode: 0o600 },
    );
    await writeFile(
      join(target, ".pdt-storage-state.json"),
      JSON.stringify({
        version: 1,
        state: "complete",
        files: files.length,
        bytes: bytes.toString(),
        completedAt: new Date().toISOString(),
      }),
      { mode: 0o600 },
    );
    return {
      mode: "copied",
      files: files.length,
      bytes: bytes.toString(),
      sourcePreserved: true,
    };
  } catch (error) {
    // target was created by this invocation and verified independent from every source.
    await rm(target, { recursive: true, force: true });
    throw error;
  }
}

export async function migrationMain(args = process.argv.slice(2)) {
  loadEnv({ path: resolve("../../.env") });
  loadEnv();
  const options: Record<string, string> = {};
  let copy = false;
  while (args.length) {
    const key = args.shift()!;
    if (key === "--offline-copy") {
      copy = true;
      continue;
    }
    if (
      ![
        "--destination",
        "--source-sped",
        "--source-media",
        "--source-products",
        "--source-uploads",
      ].includes(key) ||
      !args.length ||
      args[0].startsWith("--")
    )
      throw new Error(
        "Use --destination <pasta nova>, --offline-copy e origens opcionais --source-sped/media/products/uploads.",
      );
    options[key] = args.shift()!;
  }
  if (!options["--destination"])
    throw new Error(
      "Informe --destination com uma pasta nova. Sem --offline-copy, apenas o plano é calculado.",
    );
  const overrides = {
    // Explicit source options must exist; a typo must never silently omit a domain.
    SPED_STORAGE_PATH: options["--source-sped"],
    DISPLAY_MEDIA_STORAGE_PATH: options["--source-media"],
    PRODUCT_IMAGE_STORAGE_PATH: options["--source-products"],
  };
  const reader: StorageConfigReader = {
    get: <T>(key: string) => (overrides[key] ?? process.env[key]) as T,
  };
  for (const option of [
    "--source-sped",
    "--source-media",
    "--source-products",
    "--source-uploads",
  ]) {
    if (options[option]) {
      const source = await lstat(resolve(options[option]));
      if (!source.isDirectory() || source.isSymbolicLink())
        throw new Error("Uma origem explícita não é um diretório válido.");
    }
  }
  console.info(
    JSON.stringify(
      await migrateStorage(
        options["--destination"],
        reader,
        copy,
        options["--source-uploads"],
      ),
    ),
  );
  console.info(
    copy
      ? "Cópia verificada. Configure PDT_STORAGE_PATH com o destino, monte a pasta no container e valide antes de remover qualquer origem."
      : "Plano calculado. Pare todas as APIs/workers antes de executar novamente com --offline-copy.",
  );
}

if (require.main === module)
  migrationMain().catch(() => {
    console.error(
      "A migração não foi concluída. Verifique destino novo, espaço, permissões e a ausência de escritas nas origens. Nenhuma origem foi removida.",
    );
    process.exitCode = 1;
  });
