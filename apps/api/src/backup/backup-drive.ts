import { open, stat } from "node:fs/promises";
import { basename } from "node:path";
import type { OAuth2Client } from "google-auth-library";
import type { drive_v3 } from "googleapis";
import { hashFile, BackupManifest } from "./backup-archive";

export function isCompleteBackup(file: drive_v3.Schema$File, id: string) {
  return (
    !!file.id &&
    file.appProperties?.pdtBackupFormat === "1" &&
    file.appProperties?.installationId === id &&
    file.appProperties?.state === "complete" &&
    file.appProperties?.verified === "true" &&
    file.name?.endsWith(".pdtbackup")
  );
}

// Explicit resumable upload. A failed chunk is reconciled with the server's offset before retry.
// Never log an upload URL, an OAuth response, an authorization header or driver error payload.
export async function uploadCompleteBackup(
  drive: drive_v3.Drive,
  auth: OAuth2Client,
  folderId: string,
  archive: string,
  manifest: BackupManifest,
) {
  const size = (await stat(archive)).size;
  const md5 = await hashFile(archive, "md5");
  const start = await auth.request<any>({
    method: "POST",
    url: "https://www.googleapis.com/upload/drive/v3/files",
    params: { uploadType: "resumable", supportsAllDrives: true, fields: "id" },
    headers: {
      "X-Upload-Content-Type": "application/octet-stream",
      "X-Upload-Content-Length": String(size),
    },
    data: {
      name: basename(archive),
      parents: [folderId],
      appProperties: {
        pdtBackupFormat: "1",
        installationId: manifest.installationId,
        backupId: manifest.backupId,
        state: "uploading",
        verified: "false",
      },
    },
    timeout: 60_000,
    retry: false,
  });
  const location =
    typeof (start.headers as any).get === "function"
      ? (start.headers as any).get("location")
      : (start.headers as any).location;
  if (!location || !/^https:\/\/www\.googleapis\.com\//.test(location))
    throw new Error("Google Drive não iniciou a sessão de upload.");
  const handle = await open(archive, "r");
  let offset = 0;
  let failures = 0;
  let fileId: string | undefined;
  const uploadedOffset = (response: any) => {
    const range =
      typeof response.headers.get === "function"
        ? response.headers.get("range")
        : response.headers.range;
    if (!range) return 0;
    const matched = /^bytes=0-(\d+)$/.exec(range);
    if (!matched) throw new Error("Resposta de upload inválida.");
    const next = Number(matched[1]) + 1;
    if (!Number.isSafeInteger(next) || next < 0 || next > size)
      throw new Error("Resposta de upload inválida.");
    return next;
  };
  try {
    while (offset < size) {
      const chunk = Buffer.alloc(Math.min(8 * 1024 ** 2, size - offset));
      const read = await handle.read(chunk, 0, chunk.length, offset);
      if (read.bytesRead !== chunk.length)
        throw new Error("Arquivo local mudou durante o envio.");
      try {
        const result = await auth.request<any>({
          method: "PUT",
          url: location,
          headers: {
            "Content-Length": String(chunk.length),
            "Content-Range": `bytes ${offset}-${offset + chunk.length - 1}/${size}`,
          },
          data: chunk,
          timeout: 120_000,
          retry: false,
          validateStatus: (status) => [200, 201, 308].includes(status),
        });
        if (result.status === 308) {
          const next = uploadedOffset(result);
          if (next <= offset || next > offset + chunk.length)
            throw new Error("O upload não avançou.");
          offset = next;
        } else {
          offset = size;
          fileId = result.data.id;
        }
        failures = 0;
      } catch {
        if (++failures > 3)
          throw new Error(
            "Falha no envio retomável ao Google Drive. O backup não foi publicado.",
          );
        await new Promise((done) => setTimeout(done, failures * 1000));
        try {
          const status = await auth.request<any>({
            method: "PUT",
            url: location,
            headers: {
              "Content-Length": "0",
              "Content-Range": `bytes */${size}`,
            },
            timeout: 60_000,
            retry: false,
            validateStatus: (value) => [200, 201, 308].includes(value),
          });
          if (status.status === 308) offset = uploadedOffset(status);
          else {
            offset = size;
            fileId = status.data.id;
          }
        } catch {
          /* Retry status/chunk at the last known server offset. */
        }
      }
    }
  } finally {
    await handle.close();
  }
  if (!fileId) throw new Error("Google Drive não confirmou o arquivo enviado.");
  const remote = await drive.files.get({
    fileId,
    fields: "id,size,md5Checksum",
    supportsAllDrives: true,
  });
  if (remote.data.size !== String(size) || remote.data.md5Checksum !== md5)
    throw new Error(
      "Integridade do arquivo no Google Drive não confere. A geração permanece incompleta.",
    );
  await drive.files.update({
    fileId,
    supportsAllDrives: true,
    requestBody: { appProperties: { state: "complete", verified: "true" } },
  });
  return fileId;
}

export async function retainCompleteBackups(
  drive: drive_v3.Drive,
  folderId: string,
  id: string,
  keep: number,
  newestId: string,
) {
  const files: drive_v3.Schema$File[] = [];
  let pageToken: string | undefined;
  do {
    const page = await drive.files.list({
      q: `'${folderId.replace(/'/g, "\\'")}' in parents and trashed=false`,
      fields: "nextPageToken,files(id,name,appProperties,createdTime)",
      orderBy: "createdTime desc",
      pageSize: 200,
      pageToken,
      includeItemsFromAllDrives: true,
      supportsAllDrives: true,
    });
    files.push(
      ...(page.data.files ?? []).filter((file) => isCompleteBackup(file, id)),
    );
    pageToken = page.data.nextPageToken || undefined;
  } while (pageToken);
  // Retention is limited to verified, complete generations of THIS installation. Legacy dumps remain.
  for (const file of files.slice(keep))
    if (file.id !== newestId)
      await drive.files.delete({ fileId: file.id!, supportsAllDrives: true });
}
