import type { ParameterListItem } from "../types/parameters";

// A API já interpretou o JSON. Uma string como "false" continua sendo texto.
export function jsonEditorText(item: Pick<ParameterListItem, "source" | "value" | "valueError">): string {
  if (!item.source || item.valueError) return "";
  return JSON.stringify(item.value, null, 2);
}

export function validJsonText(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}
