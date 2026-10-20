import { randomBytes } from "node:crypto";
import { cp, mkdir, rename, stat, statfs, writeFile } from "node:fs/promises";
import { measureStorage } from "../storage/storage-inventory";
import { dirname, isAbsolute, join, resolve, relative, sep } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Pool } from "pg";
import { extractEncryptedArchive } from "./backup-archive";
import { readBackupKey } from "./backup-config";
import { postgresEnvironment } from "./postgres-tools";

const exec = promisify(execFile);

export async function prepareRecoveredUploads(target: string) {
  const size = await measureStorage({ root: join(target, "files") });
  const disk = await statfs(target);
  if (BigInt(disk.bavail) * BigInt(disk.bsize) < size.bytes + 64n * 1024n ** 2n)
    throw new Error(
      "Espaço insuficiente para preparar o armazenamento recuperado.",
    );
  const uploads = join(target, "uploads");
  await mkdir(uploads, { mode: 0o700 });
  for (const [source, destination] of [
    ["extra-uploads", ""],
    ["mobile-releases", "mobile-updates/android"],
    ["display-releases", "display-updates/android"],
  ]) {
    const folder = join(target, "files", source);
    const output = join(uploads, destination);
    await mkdir(output, { recursive: true, mode: 0o700 });
    try {
      await stat(folder);
    } catch (error: any) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    await cp(folder, output, {
      recursive: true,
      force: false,
      errorOnExist: true,
    });
  }
  const roots = {
    PDT_STORAGE_PATH: join(target, "storage"),
    SPED_STORAGE_PATH: join(target, "storage/sped"),
    DISPLAY_MEDIA_STORAGE_PATH: join(target, "storage/display-media"),
    PRODUCT_IMAGE_STORAGE_PATH: join(target, "storage/product-images"),
    uploads,
  };
  for (const domain of ["sped", "display-media", "product-images"])
    await mkdir(join(target, "files", domain), {
      recursive: true,
      mode: 0o700,
    });
  await mkdir(roots.PDT_STORAGE_PATH, { mode: 0o700 });
  for (const domain of ["sped", "display-media", "product-images"]) {
    await cp(
      join(target, "files", domain),
      join(roots.PDT_STORAGE_PATH, domain),
      { recursive: true, force: false, errorOnExist: true },
    );
  }
  await rename(uploads, join(roots.PDT_STORAGE_PATH, "uploads"));
  roots.uploads = join(roots.PDT_STORAGE_PATH, "uploads");
  await writeFile(
    join(roots.PDT_STORAGE_PATH, ".pdt-storage-state.json"),
    JSON.stringify({
      version: 1,
      state: "complete",
      recoveredAt: new Date().toISOString(),
    }),
    { flag: "wx", mode: 0o600 },
  );
  await writeFile(
    join(target, "runtime/storage-roots.json"),
    JSON.stringify(roots, null, 2),
    { flag: "wx", mode: 0o600 },
  );
  return roots;
}

export async function restoreEmptyDatabase(
  databaseUrl: string,
  dump: string,
  command = process.env.PG_RESTORE_PATH || "pg_restore",
) {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 1,
    connectionTimeoutMillis: 15_000,
  });
  try {
    const result = await pool.query(`SELECT EXISTS (
      SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'
        AND c.relkind IN ('r','p','v','m','S','f')
    ) AS populated`);
    if (result.rows[0].populated)
      throw new Error(
        "A restauração exige um banco de destino vazio. Crie um banco novo.",
      );
  } finally {
    await pool.end();
  }
  try {
    const env = postgresEnvironment(databaseUrl);
    await exec(
      command,
      [
        "--dbname",
        env.PGDATABASE!,
        "--exit-on-error",
        "--single-transaction",
        "--no-owner",
        "--no-privileges",
        dump,
      ],
      {
        env,
        maxBuffer: 4 * 1024 ** 2,
      },
    );
  } catch {
    throw new Error(
      "Falha no pg_restore. A transação foi interrompida; confira versão, extensões e permissões do destino.",
    );
  }
}

export async function main(args = process.argv.slice(2)) {
  const action = args.shift();
  const options: Record<string, string> = {};
  while (args.length) {
    const option = args.shift()!;
    if (!/^--[a-z-]+$/.test(option) || !args.length || args[0].startsWith("--"))
      throw new Error(
        "Argumentos inválidos. Use --archive, --destination e --key-file com seus valores.",
      );
    options[option.slice(2)] = args.shift()!;
  }
  if (action === "generate-key") {
    const filename = options["key-file"];
    if (!filename || !isAbsolute(filename))
      throw new Error(
        "Informe --key-file com um caminho absoluto fora do repositório.",
      );
    const fromRepo = relative(
      resolve(__dirname, "../../../.."),
      resolve(filename),
    );
    if (
      !fromRepo ||
      (!fromRepo.startsWith(`..${sep}`) &&
        fromRepo !== ".." &&
        !isAbsolute(fromRepo))
    )
      throw new Error("A chave precisa ficar fora do repositório.");
    await mkdir(dirname(filename), { recursive: true, mode: 0o700 });
    await writeFile(filename, randomBytes(32).toString("hex") + "\n", {
      flag: "wx",
      mode: 0o600,
    });
    console.info(
      "Chave criada. Guarde uma cópia independente e configure BACKUP_ENCRYPTION_KEY_FILE com esse caminho. O conteúdo não será exibido.",
    );
    return;
  }
  if (
    !["verify", "restore"].includes(action || "") ||
    !options.archive ||
    !options.destination
  )
    throw new Error(
      "Use verify ou restore --archive <pacote> --destination <diretório novo> --key-file <chave>.",
    );
  const target = resolve(options.destination);
  const key = await readBackupKey(options["key-file"]);
  let manifest;
  try {
    manifest = await extractEncryptedArchive(
      resolve(options.archive),
      target,
      key,
    );
  } finally {
    key.fill(0);
  }
  if (action === "restore") {
    const variable = options["database-url-env"] || "PDT_RESTORE_DATABASE_URL";
    if (!/^[A-Z_][A-Z0-9_]*$/.test(variable) || !process.env[variable])
      throw new Error(
        "Configure PDT_RESTORE_DATABASE_URL para um banco novo ou informe --database-url-env. O pacote extraído permanece no destino.",
      );
    await prepareRecoveredUploads(target);
    await restoreEmptyDatabase(
      process.env[variable]!,
      join(target, "database/main.dump"),
    );
  }
  console.info(
    JSON.stringify({
      ok: true,
      action,
      installationId: manifest.installationId,
      files: manifest.files.length,
      destination: target,
    }),
  );
  console.info(
    "Configuração protegida em runtime/environment.json. Revise endereços e configure as raízes de arquivos antes de iniciar a API. Não publique esse diretório.",
  );
}

if (require.main === module)
  main().catch((error) => {
    // Operational errors only; never dump a pg/OAuth error object, URL or environment.
    console.error(
      error instanceof Error && !("severity" in error)
        ? error.message
        : "Falha na recuperação. Verifique o destino e as permissões.",
    );
    process.exitCode = 1;
  });
