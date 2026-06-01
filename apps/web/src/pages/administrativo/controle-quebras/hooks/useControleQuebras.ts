import { useCallback } from "react";
import { API_BASE, api, authHeaders } from "../../../../services/api";
import type { ControleQuebrasRow, GetControleQuebrasParams } from "../types";

const BASE = `${API_BASE}/api/controle-quebras`;

export function useControleQuebras(token?: string | null) {
  const fetchControleQuebras = useCallback(
    async (filters: GetControleQuebrasParams) => {
      const qs = new URLSearchParams();

      if (filters?.initialDate) qs.set("initialDate", filters.initialDate);
      if (filters?.finalDate) qs.set("finalDate", filters.finalDate);
      if (filters?.storeIds?.length) {
        qs.set("storeIds", filters.storeIds.map(String).join(","));
      }
      if (filters?.mercadologicoPair?.length) {
        qs.set(
          "mercadologicoPair",
          filters.mercadologicoPair
            .map((item) => `${item.mercadologico1}:${item.mercadologico2}`)
            .join(","),
        );
      }

      const url = `${BASE}${qs.toString() ? `?${qs.toString()}` : ""}`;
      return api<ControleQuebrasRow[]>(url, { headers: authHeaders(token) });
    },
    [token],
  );

  return { fetchControleQuebras } as const;
}
