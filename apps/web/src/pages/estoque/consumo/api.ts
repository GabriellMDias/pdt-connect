import { API_BASE, api, authHeaders } from "../../../services/api";
import type {
  ConsumptionFilters,
  ConsumptionLookupItem,
  PaginatedConsumptionRows,
  ReverseConsumptionResponse,
} from "./types";

function appendOptionalNumber(
  params: URLSearchParams,
  key: string,
  value: number | null | undefined,
) {
  if (value != null && Number.isFinite(value)) {
    params.set(key, String(value));
  }
}

export function searchConsumptionTypes(
  token: string | null | undefined,
  search: string,
) {
  const params = new URLSearchParams();
  const trimmed = search.trim();
  if (trimmed) params.set("search", trimmed);
  params.set("limit", "50");

  return api<ConsumptionLookupItem[]>(
    `${API_BASE}/api/stock/consumption/types?${params.toString()}`,
    { headers: authHeaders(token) },
  );
}

export function searchConsumptionProducts(
  token: string | null | undefined,
  search: string,
) {
  const params = new URLSearchParams();
  const trimmed = search.trim();
  if (trimmed) params.set("search", trimmed);
  params.set("limit", "50");

  return api<ConsumptionLookupItem[]>(
    `${API_BASE}/api/stock/consumption/products?${params.toString()}`,
    { headers: authHeaders(token) },
  );
}

export function listConsumptions(
  token: string | null | undefined,
  filters: ConsumptionFilters,
  page: number,
  pageSize: number,
) {
  const params = new URLSearchParams({
    initialDate: filters.initialDate,
    finalDate: filters.finalDate,
    page: String(page),
    pageSize: String(pageSize),
  });

  if (filters.storeIds.length > 0) {
    params.set("storeIds", filters.storeIds.join(","));
  }

  appendOptionalNumber(params, "consumptionTypeId", filters.consumptionTypeId);
  appendOptionalNumber(params, "productId", filters.productId);

  return api<PaginatedConsumptionRows>(
    `${API_BASE}/api/stock/consumption?${params.toString()}`,
    { headers: authHeaders(token) },
  );
}

export function reverseConsumptions(
  token: string | null | undefined,
  consumptionIds: number[],
) {
  return api<ReverseConsumptionResponse>(
    `${API_BASE}/api/stock/consumption/reverse`,
    {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ consumptionIds }),
    },
  );
}
