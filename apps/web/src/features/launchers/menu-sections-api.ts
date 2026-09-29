import { API_BASE, api, authHeaders } from "../../services/api";
import type { LauncherMenuSection } from "../report-builder/launcher-menu";

const BASE = `${API_BASE}/api/launcher-menu/sections`;
export const LAUNCHER_MENU_SECTIONS_CHANGED = "launcher-menu-sections:changed";
export const menuSectionsApi = {
  list: (token?: string | null, signal?: AbortSignal) =>
    api<LauncherMenuSection[]>(BASE, { headers: authHeaders(token), signal }),
  create: (
    token: string | null | undefined,
    body: Pick<
      LauncherMenuSection,
      "label" | "parentMenuKey" | "iconKey" | "sortOrder"
    >,
  ) =>
    api<LauncherMenuSection>(BASE, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),
  update: (
    token: string | null | undefined,
    id: string,
    body: Pick<
      LauncherMenuSection,
      "label" | "parentMenuKey" | "iconKey" | "sortOrder"
    >,
  ) =>
    api<LauncherMenuSection>(`${BASE}/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),
  remove: (token: string | null | undefined, id: string) =>
    api<{ id: string; deleted: boolean }>(`${BASE}/${id}`, {
      method: "DELETE",
      headers: authHeaders(token),
    }),
};
