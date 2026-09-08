import { API_BASE, api, authHeaders } from "../../../services/api";
import type {
  DisplayMedia,
  DisplayMediaPlaylist,
  DisplayMediaPlaylistSummary,
  PaginatedResponse,
  PlaylistInput,
} from "./types";

const BASE = `${API_BASE}/api/display-media`;

function authorizationHeader(token?: string | null) {
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

function extractUploadError(raw: string, status: number) {
  if (!raw) return `Falha no upload (${status}).`;
  try {
    const parsed = JSON.parse(raw) as { message?: string | string[] };
    if (Array.isArray(parsed.message)) return parsed.message.join("; ");
    if (typeof parsed.message === "string") return parsed.message;
  } catch {
    // Mantém o texto original como fallback.
  }
  return raw;
}

export const displayMediaApi = {
  listPlaylists: (token?: string | null, page = 1, pageSize = 20) =>
    api<PaginatedResponse<DisplayMediaPlaylistSummary>>(
      `${BASE}/playlists?page=${page}&pageSize=${pageSize}`,
      { headers: authHeaders(token) },
    ),

  listAllPlaylists: async (token?: string | null) => {
    const first = await displayMediaApi.listPlaylists(token, 1, 100);
    const items = [...first.items];
    const totalPages = Math.ceil(first.total / first.pageSize);
    for (let page = 2; page <= totalPages; page += 1) {
      const response = await displayMediaApi.listPlaylists(token, page, 100);
      items.push(...response.items);
    }
    return items;
  },

  getPlaylist: (id: string, token?: string | null) =>
    api<DisplayMediaPlaylist>(`${BASE}/playlists/${id}`, {
      headers: authHeaders(token),
    }),

  createPlaylist: (payload: PlaylistInput, token?: string | null) =>
    api<DisplayMediaPlaylist>(`${BASE}/playlists`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }),

  updatePlaylist: (id: string, payload: PlaylistInput, token?: string | null) =>
    api<DisplayMediaPlaylist>(`${BASE}/playlists/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }),

  deletePlaylist: (id: string, token?: string | null) =>
    api<{ id: string; title: string; deleted: true }>(
      `${BASE}/playlists/${id}`,
      { method: "DELETE", headers: authHeaders(token) },
    ),

  listMedia: (token?: string | null, page = 1, pageSize = 24) =>
    api<PaginatedResponse<DisplayMedia>>(
      `${BASE}?page=${page}&pageSize=${pageSize}`,
      { headers: authHeaders(token) },
    ),

  addItem: (playlistId: string, mediaId: string, token?: string | null) =>
    api<DisplayMediaPlaylist>(`${BASE}/playlists/${playlistId}/items`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ mediaId }),
    }),

  removeItem: (playlistId: string, itemId: string, token?: string | null) =>
    api<DisplayMediaPlaylist>(
      `${BASE}/playlists/${playlistId}/items/${itemId}`,
      { method: "DELETE", headers: authHeaders(token) },
    ),

  reorderItems: (
    playlistId: string,
    itemIds: string[],
    token?: string | null,
  ) =>
    api<DisplayMediaPlaylist>(`${BASE}/playlists/${playlistId}/items/order`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify({ itemIds }),
    }),

  upload: (
    file: File,
    token: string | null | undefined,
    onProgress: (percentage: number) => void,
  ) =>
    new Promise<DisplayMedia>((resolve, reject) => {
      const type = file.type.startsWith("image/") ? "images" : "videos";
      const formData = new FormData();
      formData.append("file", file);

      const request = new XMLHttpRequest();
      request.open("POST", `${BASE}/${type}`);
      if (token) request.setRequestHeader("Authorization", `Bearer ${token}`);
      request.upload.addEventListener("progress", (event) => {
        if (!event.lengthComputable) return;
        onProgress(Math.round((event.loaded / event.total) * 100));
      });
      request.addEventListener("load", () => {
        if (request.status < 200 || request.status >= 300) {
          reject(
            new Error(extractUploadError(request.responseText, request.status)),
          );
          return;
        }
        try {
          resolve(JSON.parse(request.responseText) as DisplayMedia);
        } catch {
          reject(
            new Error("A API retornou uma resposta inválida para o upload."),
          );
        }
      });
      request.addEventListener("error", () =>
        reject(new Error("Não foi possível conectar à API durante o upload.")),
      );
      request.send(formData);
    }),

  loadPreviewUrl: async (mediaId: string, token?: string | null) => {
    const response = await fetch(`${BASE}/${mediaId}/content`, {
      headers: authorizationHeader(token),
    });
    if (!response.ok) {
      const raw = await response.text();
      throw new Error(extractUploadError(raw, response.status));
    }
    return URL.createObjectURL(await response.blob());
  },
};
