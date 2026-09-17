import { API_BASE, api, authHeaders } from "../../../services/api";
import type {
  AvailableDisplayProductListingsResponse,
  DeleteDisplayResponse,
  DisplayDetail,
  DisplayListItem,
  DisplayPairingLookup,
  DisplayPlaylistScheduleInput,
  DisplayPlaylistsResponse,
  DisplayProductListingsResponse,
  UpdateDisplayConfigurationInput,
} from "./types";

const DISPLAYS_BASE = `${API_BASE}/api/displays`;

export const displaysApi = {
  list(token: string | null | undefined) {
    return api<DisplayListItem[]>(DISPLAYS_BASE, {
      headers: authHeaders(token),
    });
  },

  create(token: string | null | undefined, name: string) {
    return api<DisplayDetail>(DISPLAYS_BASE, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ name }),
    });
  },

  get(token: string | null | undefined, displayId: string) {
    return api<DisplayDetail>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}`,
      { headers: authHeaders(token) },
    );
  },

  update(
    token: string | null | undefined,
    displayId: string,
    input: UpdateDisplayConfigurationInput,
  ) {
    return api<DisplayDetail>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}`,
      {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify(input),
      },
    );
  },

  unlink(
    token: string | null | undefined,
    displayId: string,
    expectedCredentialVersion: number,
  ) {
    return api<DisplayDetail>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/unlink`,
      {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({ expectedCredentialVersion }),
      },
    );
  },

  deleteDisplay(token: string | null | undefined, displayId: string) {
    return api<DeleteDisplayResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}`,
      {
        method: "DELETE",
        headers: authHeaders(token),
      },
    );
  },

  listPlaylists(token: string | null | undefined, displayId: string) {
    return api<DisplayPlaylistsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/playlists`,
      { headers: authHeaders(token) },
    );
  },

  addPlaylist(
    token: string | null | undefined,
    displayId: string,
    input: {
      playlistId: string;
      active?: boolean;
      schedule: DisplayPlaylistScheduleInput;
    },
  ) {
    return api<DisplayPlaylistsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/playlists`,
      {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify(input),
      },
    );
  },

  updatePlaylistSchedule(
    token: string | null | undefined,
    displayId: string,
    assignmentId: string,
    schedule: DisplayPlaylistScheduleInput,
  ) {
    return api<DisplayPlaylistsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/playlists/${encodeURIComponent(assignmentId)}`,
      {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ schedule }),
      },
    );
  },

  togglePlaylist(
    token: string | null | undefined,
    displayId: string,
    assignmentId: string,
    active: boolean,
  ) {
    return api<DisplayPlaylistsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/playlists/${encodeURIComponent(assignmentId)}/active`,
      {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ active }),
      },
    );
  },

  removePlaylist(
    token: string | null | undefined,
    displayId: string,
    assignmentId: string,
  ) {
    return api<DisplayPlaylistsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/playlists/${encodeURIComponent(assignmentId)}`,
      { method: "DELETE", headers: authHeaders(token) },
    );
  },

  reorderPlaylists(
    token: string | null | undefined,
    displayId: string,
    assignmentIds: string[],
  ) {
    return api<DisplayPlaylistsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/playlists/order`,
      {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ assignmentIds }),
      },
    );
  },

  listProductListings(token: string | null | undefined, displayId: string) {
    return api<DisplayProductListingsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/product-listings`,
      { headers: authHeaders(token) },
    );
  },

  listAvailableProductListings(
    token: string | null | undefined,
    displayId: string,
    input: { description?: string; page: number; pageSize: number },
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams({
      page: String(input.page),
      pageSize: String(input.pageSize),
    });
    if (input.description) params.set("description", input.description);
    return api<AvailableDisplayProductListingsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/product-listings/available?${params}`,
      { headers: authHeaders(token), signal },
    );
  },

  addProductListing(
    token: string | null | undefined,
    displayId: string,
    listingId: string,
  ) {
    return api<DisplayProductListingsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/product-listings`,
      {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({ listingId, active: true }),
      },
    );
  },

  toggleProductListing(
    token: string | null | undefined,
    displayId: string,
    assignmentId: string,
    active: boolean,
  ) {
    return api<DisplayProductListingsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/product-listings/${encodeURIComponent(assignmentId)}/active`,
      {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ active }),
      },
    );
  },

  removeProductListing(
    token: string | null | undefined,
    displayId: string,
    assignmentId: string,
  ) {
    return api<DisplayProductListingsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/product-listings/${encodeURIComponent(assignmentId)}`,
      { method: "DELETE", headers: authHeaders(token) },
    );
  },

  reorderProductListings(
    token: string | null | undefined,
    displayId: string,
    assignmentIds: string[],
  ) {
    return api<DisplayProductListingsResponse>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/product-listings/order`,
      {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ assignmentIds }),
      },
    );
  },

  lookupPairing(token: string | null | undefined, code: string) {
    return api<DisplayPairingLookup>(`${DISPLAYS_BASE}/pairing/lookup`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ code }),
    });
  },

  link(
    token: string | null | undefined,
    displayId: string,
    input: { code: string },
  ) {
    return api<DisplayListItem>(
      `${DISPLAYS_BASE}/${encodeURIComponent(displayId)}/link`,
      {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify(input),
      },
    );
  },
};
