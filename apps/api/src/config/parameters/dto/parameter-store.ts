import { BadRequestException } from "@nestjs/common";

export const MAX_STORE_ID = 2147483647;

// O parser simples do Express mantém colchetes no nome da chave. Se forem
// descartados pela whitelist, uma edição destinada a uma loja vira global.
export function assertStoreField(fields: Record<string, unknown>, allowStoreId = true) {
  for (const key of Object.keys(fields)) {
    if (key === "storeId" && allowStoreId) continue;
    if (/^store[_-]?id(?:$|\[|\.)/i.test(key.trim())) {
      throw new BadRequestException(allowStoreId
        ? "Informe a loja apenas uma vez no campo storeId."
        : "No PATCH, informe storeId somente no corpo da requisição.");
    }
  }
}

export function assertStoreId(storeId: number) {
  if (!Number.isInteger(storeId) || storeId < 1 || storeId > MAX_STORE_ID) {
    throw new BadRequestException("Identificador de loja inválido.");
  }
}

export function parameterStoreQuery(query: Record<string, unknown>) {
  assertStoreField(query);
  const { storeId } = query;
  if (storeId === undefined) return undefined;
  if (typeof storeId !== "string" || !/^\d+$/.test(storeId)) {
    throw new BadRequestException("Informe um único storeId em dígitos decimais.");
  }
  const id = Number(storeId);
  assertStoreId(id);
  return id;
}
