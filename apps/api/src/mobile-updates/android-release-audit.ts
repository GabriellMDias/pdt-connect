import { lstat, realpath } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";
import type { MobileAppRelease } from "@prisma/client";
import { hashFile } from "../backup/backup-archive";
import { InventoryFile, walkStorage } from "../storage/storage-inventory";

export type ReleaseRecord = Pick<
  MobileAppRelease,
  "id" | "product" | "storagePath" | "sha256"
> & { fileSizeBytes: string };

type Issue = {
  id: number;
  reason: "path" | "duplicate" | "metadata" | "missing" | "size" | "sha256";
};

function channelReport() {
  return {
    records: 0,
    verified: 0,
    unreferenced: 0,
    temporary: 0,
    issues: [] as Issue[],
  };
}

const directories = {
  PDT_MOBILE: "mobile-updates",
  PDT_DISPLAY: "display-updates",
} as const;

// Não percorra backups, anexos gerais ou subpastas alheias aos dois canais.
function exclude(key: string) {
  const [channel, folder, name, nested] = key.split("/");
  return (
    (channel !== directories.PDT_MOBILE &&
      channel !== directories.PDT_DISPLAY) ||
    (folder !== undefined && folder !== "android" && folder !== "tmp") ||
    (name !== undefined && !name.toLowerCase().endsWith(".apk")) ||
    nested !== undefined
  );
}

async function checkFile(
  file: InventoryFile | undefined,
  release: ReleaseRecord,
): Promise<Issue["reason"] | undefined> {
  if (
    !/^[1-9]\d*$/.test(release.fileSizeBytes) ||
    !/^[a-f0-9]{64}$/i.test(release.sha256)
  )
    return "metadata";
  if (!file) return "missing";
  if (BigInt(release.fileSizeBytes) !== BigInt(file.size)) return "size";

  const digest = await hashFile(file.absolute);
  const after = await lstat(file.absolute);
  if (
    !after.isFile() ||
    after.ino !== file.ino ||
    after.size !== file.size ||
    after.mtimeMs !== file.mtimeMs
  ) {
    throw new Error("Arquivo alterado durante a conferência.");
  }
  if (digest !== release.sha256.toLowerCase()) return "sha256";
}

export async function auditAndroidReleases(
  uploads: string,
  rows: ReleaseRecord[],
) {
  if (
    !isAbsolute(uploads) ||
    !(await lstat(uploads)).isDirectory() ||
    relative(uploads, await realpath(uploads)) !== ""
  ) {
    throw new Error("Raiz de uploads inválida ou contém links.");
  }

  const report = { PDT_MOBILE: channelReport(), PDT_DISPLAY: channelReport() };
  const references = new Map<string, number>();
  // Mesmo um vínculo incompatível com o backup deve proteger a cópia do inventário.
  const releases = rows.map((row) => {
    const key = row.storagePath.replace(/\\/g, "/");
    references.set(key, (references.get(key) ?? 0) + 1);
    return { row, key };
  });

  const files = new Map<string, InventoryFile>();
  for await (const file of walkStorage({ root: uploads, exclude })) {
    const [channel, folder, name] = file.key.split("/");
    if (!name) throw new Error("Estrutura de uploads inválida.");
    const result =
      channel === directories.PDT_MOBILE
        ? report.PDT_MOBILE
        : report.PDT_DISPLAY;
    if (folder === "tmp") result.temporary++;
    else if (!references.has(file.key)) result.unreferenced++;
    else files.set(file.key, file);
  }

  for (const { row, key } of releases) {
    const result = report[row.product];
    result.records++;
    let reason: Issue["reason"] | undefined;
    if (
      !key.startsWith(`${directories[row.product]}/android/`) ||
      !/^[^/]+\/android\/[^/]+\.apk$/.test(key) ||
      key !== row.storagePath
    ) {
      reason = "path";
    } else if (references.get(key) > 1) {
      reason = "duplicate";
    } else {
      // O caminho aberto vem do inventário, nunca de um valor do banco.
      reason = await checkFile(files.get(key), row);
    }
    if (reason) result.issues.push({ id: row.id, reason });
    else result.verified++;
  }
  return report;
}
