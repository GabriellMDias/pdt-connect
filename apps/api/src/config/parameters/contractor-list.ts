export const CONTRACTOR_PARAMETER = "vr.prest_serv";
export const CONTRACTOR_LIST_ERROR =
  "O parâmetro de prestadores exige um objeto com a lista cpfs. Confira os itens antes de salvar.";

// A sincronização aceita números e texto formatado. Só uma lista explicitamente
// vazia pode indicar que não há prestadores a manter no clube.
export function isContractorList(value: unknown): value is { cpfs: (string | number)[] } {
  if (!value || typeof value !== "object" || !("cpfs" in value)) return false;
  return Array.isArray(value.cpfs) && value.cpfs.every(item =>
    typeof item === "string" ? /\d/.test(item) : Number.isFinite(item),
  );
}
