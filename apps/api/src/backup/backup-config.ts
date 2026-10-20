import { lstat, readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";

export const BACKUP_DOMAINS = [
  "sped",
  "display-media",
  "product-images",
  "mobile-releases",
  "display-releases",
  "extra-uploads",
  "server-config",
] as const;
export type BackupDomain = (typeof BACKUP_DOMAINS)[number];

export function installationId(): string {
  const value = process.env.BACKUP_INSTALLATION_ID?.trim() || "";
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,63}$/.test(value)) {
    throw new Error(
      "Configure BACKUP_INSTALLATION_ID com 3 a 64 letras, números, _ ou -. Preserve esse identificador no novo servidor.",
    );
  }
  return value;
}

export async function readBackupKey(
  filename = process.env.BACKUP_ENCRYPTION_KEY_FILE,
): Promise<Buffer> {
  if (!filename || !isAbsolute(filename))
    throw new Error(
      "Configure BACKUP_ENCRYPTION_KEY_FILE com o caminho absoluto da chave de backup.",
    );
  const info = await lstat(filename);
  if (!info.isFile() || info.size > 256)
    throw new Error("Arquivo de chave de backup inválido.");
  const hex = (await readFile(filename, "utf8")).trim();
  if (!/^[a-fA-F0-9]{64}$/.test(hex))
    throw new Error("A chave de backup deve conter 32 bytes em hexadecimal.");
  return Buffer.from(hex, "hex");
}

export function positiveLimit(value: string | undefined, fallback: number) {
  const parsed = Number(value ?? fallback);
  if (!Number.isSafeInteger(parsed) || parsed <= 0)
    throw new Error("Limite de backup inválido.");
  return parsed;
}

// Effective application configuration only. Do not capture the entire process environment,
// cloud credentials, the encryption key, or a raw .env file implicitly.
const CONFIG_PREFIXES =
  /^(MOBILE_|DISPLAY_|PRODUCT_IMAGE_|REPORT_|DATA_DICTIONARY_|PG_|SMTP_|SWAGGER_|PDT_|SNK_|SANKHYA_|IA_MNS_)/;
const CONFIG_NAMES = new Set([
  "DATABASE_URL",
  "JWT_SECRET",
  "SPED_STORAGE_PATH",
  "PORT",
  "TZ",
  "NODE_ENV",
  "POSTGRES_DB",
  "POSTGRES_USER",
  "POSTGRES_PASSWORD",
  "POSTGRES_PORT",
  "PDTCONNECT_BOOTSTRAP",
  "BACKUP_INSTALLATION_ID",
  "BACKUP_RETENTION_COUNT",
]);
export function recoveryEnvironment(env: NodeJS.ProcessEnv = process.env) {
  return Object.fromEntries(
    Object.entries(env).filter(
      ([name, value]) =>
        value !== undefined &&
        !name.startsWith("BACKUP_ENCRYPTION_") &&
        (CONFIG_NAMES.has(name) || CONFIG_PREFIXES.test(name)),
    ),
  );
}
