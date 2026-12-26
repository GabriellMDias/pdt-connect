import { useCallback } from "react";
import { api, authHeaders, API_BASE } from "../../../../../services/api";
import type { CostCenterType, CreateCostCenterTypePayload, UpdateCostCenterTypePayload } from "../types";
import type { Id } from "../../../../../components/crud/GridForm";

export function useCostCenterTypesCrud(token?: string | null) {
  const fetchAll = useCallback(async () => {
    return api<CostCenterType[]>(`${API_BASE}/api/cost-centers/find-all-cost-center-types`, {
      headers: authHeaders(token),
    });
  }, [token]);

  const updateItem = useCallback(async (id: Id, data: UpdateCostCenterTypePayload) => {
    if (!Number.isInteger(data.expectedVrTypeId)) {
      throw new Error("Não foi possível identificar o vínculo VR. Recarregue a página antes de editar.");
    }
    await api(`${API_BASE}/api/cost-centers/update-cost-center-type/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(data),
    });
  }, [token]);

  const createItem = useCallback(async ({ idempotencyKey, ...data }: CreateCostCenterTypePayload) => {
    if (!idempotencyKey) throw new Error("Não foi possível gerar a chave do cadastro. Tente novamente.");
    await api(`${API_BASE}/api/cost-centers/create-cost-center-type`, {
      method: "POST",
      headers: { ...authHeaders(token), "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(data),
    });
  }, [token]);

  const syncFromSnk = useCallback(async () => {
    await api(`${API_BASE}/api/cost-centers/get-cost-center-snk`, {
      method: "POST",
      headers: authHeaders(token),
    });
  }, [token]);

  return { fetchAll, updateItem, createItem, syncFromSnk } as const;
}
