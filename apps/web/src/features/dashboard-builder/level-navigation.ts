import type { DashboardLevelArgument, DashboardLevelArgumentType } from "./api";
import type { DashboardComponentEvent } from "./api";

export type LevelNavigationEntry = {
  entryId: number;
  levelKey: string;
  arguments: Record<string, unknown>;
};

export type LevelArgumentExtraction =
  | { ok: true; values: Record<string, unknown> }
  | { ok: false; missing: string[]; invalid: string[] };

export function levelArgumentsFromRow(
  definitions: DashboardLevelArgument[] | undefined,
  row: Record<string, unknown>,
  mappings?: DashboardComponentEvent["action"]["argumentMappings"],
): LevelArgumentExtraction {
  const values: Record<string, unknown> = {};
  const missing: string[] = [];
  const invalid: string[] = [];
  for (const definition of definitions ?? []) {
    const fieldName = mappings
      ? mappings.find((item) => item.argumentName === definition.name)?.value
          .fieldName
      : definition.name;
    const present =
      !!fieldName && Object.prototype.hasOwnProperty.call(row, fieldName);
    const value = present ? row[fieldName] : undefined;
    if (
      definition.required &&
      (!present || value === undefined || value === null || value === "")
    ) {
      missing.push(definition.name);
      continue;
    }
    if (present && value !== undefined && value !== null && value !== "") {
      if (!rowValueMatchesType(value, definition.type)) {
        invalid.push(definition.name);
        continue;
      }
      values[definition.name] = value;
    }
  }
  return missing.length || invalid.length
    ? { ok: false, missing, invalid }
    : { ok: true, values };
}

function rowValueMatchesType(value: unknown, type: DashboardLevelArgumentType) {
  if (type === "integer") return Number.isInteger(Number(value));
  if (type === "decimal") return Number.isFinite(Number(value));
  if (type === "boolean")
    return (
      typeof value === "boolean" ||
      ["true", "false", "1", "0"].includes(String(value).toLowerCase())
    );
  if (type === "date") return /^\d{4}-\d{2}-\d{2}$/.test(String(value));
  if (type === "datetime") return !Number.isNaN(Date.parse(String(value)));
  if (type === "time")
    return /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(String(value));
  if (type === "uuid")
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      String(value),
    );
  return typeof value === "string" || typeof value === "number";
}

export function levelArgumentSample(type: DashboardLevelArgumentType): unknown {
  if (type === "integer" || type === "decimal") return 1;
  if (type === "boolean") return true;
  if (type === "date") return "2026-01-01";
  if (type === "datetime") return "2026-01-01T00:00:00.000Z";
  if (type === "time") return "00:00:00";
  if (type === "uuid") return "00000000-0000-4000-8000-000000000001";
  return "sample";
}
