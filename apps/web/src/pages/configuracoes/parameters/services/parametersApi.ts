import { api, authHeaders } from "../../permissions/services/permissionsApi.ts";
import type { InvalidParameterValue, ParameterEffective, ParameterListItem, ParameterSource, ParameterType } from "../types/parameters";

function checkedStoreId(storeId?: number) {
  if (storeId == null) return undefined;
  if (!Number.isInteger(storeId) || storeId < 1 || storeId > 2147483647) {
    throw new Error("Selecione uma loja válida.");
  }
  return storeId;
}

function storeQuery(storeId?: number) {
  const id = checkedStoreId(storeId);
  return id === undefined ? "" : `?storeId=${id}`;
}

function validSource(source: unknown, storeId?: number): source is ParameterSource {
  return source === "GLOBAL" || (storeId != null && source === "STORE");
}

export function matchesValueError(code: unknown, type?: ParameterType): code is InvalidParameterValue["valueError"] {
  return (code === "parameter_invalid_json" && (type === undefined || type === "JSON")) ||
    (code === "parameter_invalid_integer" && (type === undefined || type === "INT"));
}

function validateEffective(result: ParameterEffective, code: string) {
  if (result?.code !== code || !["GLOBAL", "STORE"].includes(result.source) ||
      !Object.hasOwn(result, "value") || Object.hasOwn(result, "valueError")) {
    throw new Error("Resposta incompatível com o parâmetro solicitado.");
  }
  return result;
}

export const API = {
  LIST: (storeId?: number) => `/api/parameters${storeQuery(storeId)}`,
  ONE: (code: string, storeId?: number) => `/api/parameters/${encodeURIComponent(code)}${storeQuery(storeId)}`,
  PATCH: (code: string) => `/api/parameters/${encodeURIComponent(code)}`,
  TEST_EMAIL: "/api/parameters/testar-email",
};

export async function listParameters(token: string | null | undefined, storeId?: number) {
  const items = await api<ParameterListItem[]>(API.LIST(storeId), { headers: authHeaders(token) });
  for (const item of items) {
    if (Object.hasOwn(item, "valueError") && (!item.type || !matchesValueError(item.valueError, item.type) ||
        item.value !== null || !validSource(item.source, storeId))) {
      throw new Error("Resposta incompatível com a lista de parâmetros.");
    }
  }
  return items;
}

export async function getParameter(
  token: string | null | undefined, code: string, storeId?: number,
): Promise<ParameterEffective | InvalidParameterValue | null> {
  const response = await fetch(API.ONE(code, storeId), { headers: authHeaders(token) });
  if (response.status === 404 || response.status === 409) {
    const error = await response.json().catch(() => null);
    if (response.status === 404 && error?.code === "parameter_value_not_set") return null;
    if (response.status === 409 && matchesValueError(error?.code) && validSource(error.source, storeId)) {
      return { code, source: error.source, value: null, valueError: error.code };
    }
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return validateEffective(await response.json(), code);
}

export async function patchParameter(
  token: string | null | undefined,
  code: string,
  value: string,
  storeId?: number
) {
  const id = checkedStoreId(storeId);
  const result = await api<ParameterEffective>(API.PATCH(code), {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify({ value, storeId: id }),
  });
  validateEffective(result, code);
  if (result.source !== (id === undefined ? "GLOBAL" : "STORE")) {
    throw new Error("A resposta não confirmou o escopo solicitado. Confira o valor antes de tentar novamente.");
  }
  return result;
}

export async function testEmailSmtp(token: string | null | undefined, to: string) {
  return api<{ ok: true }>(API.TEST_EMAIL, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ to }),
  });
}
