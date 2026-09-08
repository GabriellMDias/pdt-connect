import { API_BASE, api, authHeaders } from "../../../services/api";
import type {
  MerchandisingResponse,
  PaginatedResponse,
  ProductFilters,
  ProductListingInput,
  ProductListingSummary,
  ProductListingStatus,
  ProductSearchItem,
} from "./types";

const BASE = `${API_BASE}/api/display-product-listings`;

function appendProductFilters(
  params: URLSearchParams,
  filters: Omit<ProductFilters, "page" | "pageSize">,
) {
  params.set("storeId", String(filters.storeId));
  params.set("listingId", filters.listingId);
  if (filters.productId !== undefined) {
    params.set("productId", String(filters.productId));
  }
  if (filters.barcode) params.set("barcode", filters.barcode);
  if (filters.description) params.set("description", filters.description);
  if (filters.selectedOnly) params.set("selectedOnly", "true");
  for (const path of filters.merchandisingPaths ?? []) {
    params.append("merchandisingPaths", path);
  }
}

export const displayProductListingsApi = {
  list: (
    token: string | null | undefined,
    input: {
      page: number;
      pageSize: number;
      storeId?: number;
      status?: ProductListingStatus;
      description?: string;
    },
  ) => {
    const params = new URLSearchParams({
      page: String(input.page),
      pageSize: String(input.pageSize),
    });
    if (input.storeId !== undefined)
      params.set("storeId", String(input.storeId));
    if (input.status) params.set("status", input.status);
    if (input.description) params.set("description", input.description);
    return api<PaginatedResponse<ProductListingSummary>>(`${BASE}?${params}`, {
      headers: authHeaders(token),
    });
  },

  get: (id: string, token?: string | null, includeProducts = false) =>
    api<ProductListingSummary>(
      `${BASE}/${id}?includeProducts=${includeProducts ? "true" : "false"}`,
      { headers: authHeaders(token) },
    ),

  create: (payload: ProductListingInput, token?: string | null) =>
    api<ProductListingSummary>(BASE, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }),

  update: (
    id: string,
    payload: Partial<ProductListingInput>,
    token?: string | null,
  ) =>
    api<ProductListingSummary>(`${BASE}/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }),

  remove: (id: string, token?: string | null) =>
    api<{ id: string; deleted: true }>(`${BASE}/${id}`, {
      method: "DELETE",
      headers: authHeaders(token),
    }),

  searchProducts: (
    filters: ProductFilters,
    token?: string | null,
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams({
      page: String(filters.page),
      pageSize: String(filters.pageSize),
    });
    appendProductFilters(params, filters);
    return api<PaginatedResponse<ProductSearchItem>>(
      `${BASE}/products/search?${params}`,
      { headers: authHeaders(token), signal },
    );
  },

  listMerchandising: (
    input: { storeId: number; level: number; parentPath: number[] },
    token?: string | null,
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams({
      storeId: String(input.storeId),
      level: String(input.level),
    });
    input.parentPath.forEach((code, index) => {
      params.set(`merchandising${index + 1}`, String(code));
    });
    return api<MerchandisingResponse>(`${BASE}/merchandising?${params}`, {
      headers: authHeaders(token),
      signal,
    });
  },

  addProducts: (id: string, productIds: number[], token?: string | null) =>
    api<{ requested: number; added: number; alreadySelected: number }>(
      `${BASE}/${id}/products`,
      {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({ productIds }),
      },
    ),

  removeProducts: (id: string, productIds: number[], token?: string | null) =>
    api<{ requested: number; removed: number }>(`${BASE}/${id}/products`, {
      method: "DELETE",
      headers: authHeaders(token),
      body: JSON.stringify({ productIds }),
    }),

  updateHighlight: (
    id: string,
    productId: number,
    highlight: boolean,
    token?: string | null,
  ) =>
    api<{ listingId: string; productId: number; highlight: boolean }>(
      `${BASE}/${id}/products/${productId}`,
      {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({ highlight }),
      },
    ),

  selectFiltered: (
    id: string,
    filters: Omit<
      ProductFilters,
      "listingId" | "page" | "pageSize" | "selectedOnly"
    >,
    token?: string | null,
  ) =>
    api<{ matched: number; added: number; alreadySelected: number }>(
      `${BASE}/${id}/products/select-filtered`,
      {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify(filters),
      },
    ),

  loadProductImageUrl: async (
    listingId: string,
    productId: number,
    token?: string | null,
    signal?: AbortSignal,
  ) => {
    const response = await fetch(
      `${BASE}/${listingId}/products/${productId}/image`,
      {
        headers: authHeaders(token),
        signal,
        cache: "default",
      },
    );
    if (!response.ok) throw new Error("Imagem indisponível.");

    const image = await response.blob();
    if (image.size <= 0 || !image.type.toLowerCase().startsWith("image/")) {
      throw new Error("Imagem indisponível.");
    }
    return URL.createObjectURL(image);
  },
};
