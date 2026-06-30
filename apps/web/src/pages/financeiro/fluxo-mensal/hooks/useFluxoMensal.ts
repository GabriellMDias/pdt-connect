import { useCallback } from "react";
import { API_BASE, api, authHeaders } from "../../../../services/api";
import type { FluxoMensalResponse, GetFluxoMensalParams } from "../types";

const BASE = `${API_BASE}/api/financeiro/fluxo-mensal`;

export function useFluxoMensal(token?: string | null) {
  const fetchFluxoMensal = useCallback(
    async (filters: GetFluxoMensalParams) => {
      const qs = new URLSearchParams();

      qs.set("storeIds", filters.storeIds.map(String).join(","));
      qs.set("initialDate", filters.initialDate);
      qs.set("finalDate", filters.finalDate);

      return api<FluxoMensalResponse>(`${BASE}?${qs.toString()}`, {
        headers: authHeaders(token),
      });
    },
    [token],
  );

  return { fetchFluxoMensal } as const;
}
