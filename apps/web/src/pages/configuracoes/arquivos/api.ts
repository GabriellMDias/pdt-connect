import { saveAs } from "file-saver";
import { API_BASE, api, authHeaders } from "../../../services/api";

export const fileAreas = {
  managed: "Arquivos gerais",
  sped: "SPEDs",
  "display-media": "Imagens e vídeos",
  "product-images": "Imagens de produtos",
  "mobile-releases": "APKs Mobile",
  "display-releases": "APKs Display",
  "extra-uploads": "Outros uploads",
} as const;
export type FileArea = keyof typeof fileAreas;
export type StorageEntry = {
  key: string;
  name: string;
  kind: "file" | "directory";
  sizeBytes: string | null;
  modifiedAt: string;
  canManage: boolean;
};
export type StorageListing = {
  area: FileArea;
  path: string;
  items: StorageEntry[];
  page: number;
  pageSize: number;
  total: number;
  pages: number;
};
export type FileConfig = {
  centralized: boolean;
  maxUploadBytes: number;
  areas: FileArea[];
};
const base = `${API_BASE}/api/storage/files`;
const bearer = (token?: string | null): Record<string, string> =>
  token ? { Authorization: `Bearer ${token}` } : {};

async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = "Não foi possível concluir a operação com o arquivo.";
    try {
      const body = await response.json();
      if (typeof body.message === "string") message = body.message;
    } catch {
      /* Keep a readable error for non-JSON gateway failures. */
    }
    throw new Error(message);
  }
  return response.json();
}

export function previewType(entry: StorageEntry): string | null {
  const extension = entry.name.split(".").pop()?.toLowerCase();
  const types: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    mp4: "video/mp4",
    webm: "video/webm",
    txt: "text/plain",
    csv: "text/plain",
    log: "text/plain",
  };
  const mime = extension ? types[extension] : undefined;
  if (
    !mime ||
    !entry.sizeBytes ||
    BigInt(entry.sizeBytes) >
      BigInt(mime === "text/plain" ? 512 * 1024 : 25 * 1024 ** 2)
  )
    return null;
  return mime;
}

async function content(area: FileArea, key: string, token?: string | null) {
  const response = await fetch(
    `${base}/content?${new URLSearchParams({ area, key })}`,
    { headers: bearer(token), cache: "no-store" },
  );
  if (!response.ok) await readResponse(response);
  return response;
}

export const storageFilesApi = {
  config: (token?: string | null) =>
    api<FileConfig>(`${base}/config`, { headers: authHeaders(token) }),
  list: (
    area: FileArea,
    path: string,
    q: string,
    page: number,
    token?: string | null,
    signal?: AbortSignal,
  ) =>
    api<StorageListing>(
      `${base}?${new URLSearchParams({ area, path, q, page: String(page), pageSize: "50" })}`,
      { headers: authHeaders(token), signal },
    ),
  upload: async (file: File, token?: string | null) => {
    const body = new FormData();
    body.append("file", file);
    return readResponse(
      await fetch(`${base}/general`, {
        method: "POST",
        headers: bearer(token),
        body,
      }),
    );
  },
  rename: (key: string, name: string, token?: string | null) =>
    api(`${base}/general`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify({ key, name }),
    }),
  delete: (key: string, token?: string | null) =>
    api(`${base}/general?${new URLSearchParams({ key })}`, {
      method: "DELETE",
      headers: authHeaders(token),
    }),
  download: async (
    area: FileArea,
    entry: StorageEntry,
    token?: string | null,
  ) => {
    const response = await content(area, entry.key, token);
    saveAs(await response.blob(), entry.name);
  },
  preview: async (
    area: FileArea,
    entry: StorageEntry,
    token?: string | null,
  ) => {
    const mime = previewType(entry);
    if (!mime)
      throw new Error("Este arquivo não oferece prévia. Utilize o download.");
    const response = await content(area, entry.key, token);
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Não foi possível abrir a prévia.");
    const limit = mime === "text/plain" ? 512 * 1024 : 25 * 1024 ** 2;
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > limit)
          throw new Error(
            "Arquivo excede o limite de prévia. Utilize o download.",
          );
        chunks.push(new Uint8Array(value));
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    const blob = new Blob(chunks, { type: mime });
    return {
      mime,
      text: mime === "text/plain" ? await blob.text() : null,
      url: mime === "text/plain" ? null : URL.createObjectURL(blob),
    };
  },
};
