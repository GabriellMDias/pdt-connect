import type { PermissionCatalogEntry, UserPermissionState } from "../types";
import { isEqualPerm } from "../utils.ts";
import { API, api, authHeaders, PermissionUserNotFound } from "./permissionsApi.ts";

export type PermissionDraft = {
  original: UserPermissionState;
  working: UserPermissionState;
};

type Batch = { permissionsCode: string[]; enable: boolean; storeId?: number };
type UserChanges = { userId: number; batches: Batch[] };
type UserPermissions = {
  userId: number;
  permissions: Array<{ code: string; global: boolean; stores: number[] }>;
};

export async function readPermissions(userId: number, catalog: PermissionCatalogEntry[], token?: string | null) {
  let data: UserPermissions;
  try {
    data = await api<UserPermissions>(API.USER(userId), { headers: authHeaders(token) });
  } catch (error) {
    if (error instanceof PermissionUserNotFound) return null;
    throw error;
  }
  if (data.userId !== userId) throw new Error("Usuário divergente na consulta de permissões.");
  const grants = new Map(data.permissions.map(grant => [grant.code, grant]));
  const state: UserPermissionState = {};
  for (const { code, useStorePermission } of catalog) {
    const grant = grants.get(code);
    const stores = grant?.stores ?? [];
    // A loja zero fica fora do seletor, mas ainda pode aparecer em vínculos somente leitura.
    state[code] = { global: grant?.global ?? false, stores: useStorePermission ? stores.filter(id => id !== 0) : stores };
  }
  return state;
}

export function permissionBatches(
  { original, working }: PermissionDraft,
  catalog: PermissionCatalogEntry[],
  perCode: boolean,
): Batch[] {
  const batches = new Map<string, Batch>();
  function add(code: string, enable: boolean, storeId?: number) {
    // A página agrupa por decisão e escopo. A modal mantém um PATCH por código.
    const key = `${enable}:${storeId ?? "global"}:${perCode ? code : ""}`;
    const batch = batches.get(key) ?? { enable, storeId, permissionsCode: [] as string[] };
    batch.permissionsCode.push(code);
    batches.set(key, batch);
  }

  for (const { code, useStorePermission } of catalog) {
    const before = original[code];
    const after = working[code];
    if (isEqualPerm(before, after)) continue;
    if (before.global !== after.global) add(code, after.global);
    if (!useStorePermission) continue;
    const previous = new Set(before.stores);
    const selected = new Set(after.stores);
    for (const id of selected) if (!previous.has(id)) add(code, true, id);
    for (const id of previous) if (!selected.has(id)) add(code, false, id);
  }
  return [...batches.values()];
}

export async function sendPermissionChanges(changes: UserChanges[], token?: string | null) {
  const requests = changes.flatMap(({ userId, batches }) => batches.map(batch =>
    api(API.USER(userId), { method: "PATCH", headers: authHeaders(token), body: JSON.stringify(batch) }),
  ));
  const results = await Promise.allSettled(requests);
  return results.every(result => result.status === "fulfilled");
}

// Reaplique ao estado confirmado apenas as intenções enviadas. Outros administradores
// podem ter alterado códigos ou lojas entre o carregamento e a releitura.
export function reconcilePermissions(original: UserPermissionState, batches: Batch[]): PermissionDraft {
  const working = { ...original };
  for (const { permissionsCode, enable, storeId } of batches) {
    for (const code of permissionsCode) {
      const current = working[code];
      if (storeId === undefined) {
        working[code] = { ...current, global: enable };
      } else {
        const stores = new Set(current.stores);
        if (enable) stores.add(storeId);
        else stores.delete(storeId);
        working[code] = { ...current, stores: [...stores] };
      }
    }
  }
  return { original, working };
}
