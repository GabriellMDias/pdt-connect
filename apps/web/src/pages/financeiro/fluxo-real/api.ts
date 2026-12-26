import { API_BASE, api, authHeaders } from "../../../services/api";
import type { FluxoFilters, FluxoRealResponse } from "./types";

export function fetchFluxoReal(
  token: string | null | undefined,
  filters: FluxoFilters,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({
    storeIds: filters.storeIds.join(","),
    initialDate: filters.initialDate,
    finalDate: filters.finalDate,
  });
  return api<FluxoRealResponse>(`${API_BASE}/api/financeiro/fluxo-real?${params}`, {
    headers: authHeaders(token),
    signal,
  });
}
