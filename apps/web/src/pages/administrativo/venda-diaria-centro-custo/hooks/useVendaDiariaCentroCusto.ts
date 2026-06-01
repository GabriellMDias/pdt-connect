import { useCallback } from "react";
import { API_BASE, api, authHeaders } from "../../../../services/api";
import type {
  GetVendaDiariaCentroCustoParams,
  VendaDiariaCentroCustoRow,
} from "../types";

const BASE = `${API_BASE}/api/venda-diaria-centro-custo`;

export function useVendaDiariaCentroCusto(token?: string | null) {
  const fetchVendaDiariaCentroCusto = useCallback(
    async (filters: GetVendaDiariaCentroCustoParams) => {
      const qs = new URLSearchParams();

      if (filters?.initialDate) qs.set("initialDate", filters.initialDate);
      if (filters?.finalDate) qs.set("finalDate", filters.finalDate);
      if (filters?.storeIds?.length) {
        qs.set("storeIds", filters.storeIds.map(String).join(","));
      }
      if (filters?.costCenterIds?.length) {
        qs.set("costCenterIds", filters.costCenterIds.map(String).join(","));
      }

      const url = `${BASE}${qs.toString() ? `?${qs.toString()}` : ""}`;
      return api<VendaDiariaCentroCustoRow[]>(url, {
        headers: authHeaders(token),
      });
    },
    [token],
  );

  return { fetchVendaDiariaCentroCusto } as const;
}
