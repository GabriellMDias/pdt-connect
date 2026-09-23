import { BadRequestException } from "@nestjs/common";
import type { ReportFieldDefinition } from "src/report-builder/report-layout.types";
import { logicalTypeByOid } from "src/report-builder/report-field-types";
import type { DashboardLevelArgument } from "./dashboard-level-arguments";

export type DashboardRowFieldMapping = {
  argumentName: string;
  value: { source: "ROW_FIELD"; fieldName: string };
};

export type DashboardComponentEvent = {
  eventType: "DOUBLE_CLICK_ROW";
  action: {
    type: "OPEN_DASHBOARD_LEVEL";
    targetLevelKey: string;
    argumentMappings: DashboardRowFieldMapping[];
  };
};

type EventLevel = {
  key: string;
  sortOrder: number;
  arguments: DashboardLevelArgument[];
};

const keyPattern = /^[A-Za-z0-9_-]{1,80}$/;
const namePattern = /^[A-Za-z_][A-Za-z0-9_]{0,79}$/;

/** NULL is the legacy next-level action; [] explicitly disables actions. */
export function dashboardComponentEvents(
  input: unknown,
): DashboardComponentEvent[] | null {
  if (input === null || input === undefined) return null;
  if (!Array.isArray(input) || input.length > 1)
    throw new BadRequestException("Eventos do componente inválidos.");
  return input.map((raw) => {
    if (!raw || typeof raw !== "object")
      throw new BadRequestException("Evento do componente inválido.");
    const event = raw as Record<string, unknown>;
    const action = event.action as Record<string, unknown> | undefined;
    if (
      event.eventType !== "DOUBLE_CLICK_ROW" ||
      !action ||
      typeof action !== "object" ||
      action.type !== "OPEN_DASHBOARD_LEVEL" ||
      typeof action.targetLevelKey !== "string" ||
      !keyPattern.test(action.targetLevelKey) ||
      !Array.isArray(action.argumentMappings) ||
      action.argumentMappings.length > 30
    )
      throw new BadRequestException("Evento ou ação não suportados.");
    const names = new Set<string>();
    const argumentMappings = action.argumentMappings.map((rawMapping) => {
      if (!rawMapping || typeof rawMapping !== "object")
        throw new BadRequestException("Mapeamento de argumento inválido.");
      const mapping = rawMapping as Record<string, unknown>;
      const value = mapping.value as Record<string, unknown> | undefined;
      if (
        typeof mapping.argumentName !== "string" ||
        !namePattern.test(mapping.argumentName) ||
        names.has(mapping.argumentName) ||
        !value ||
        typeof value !== "object" ||
        value.source !== "ROW_FIELD" ||
        typeof value.fieldName !== "string" ||
        !value.fieldName
      )
        throw new BadRequestException("Mapeamento de argumento inválido.");
      names.add(mapping.argumentName);
      return {
        argumentName: mapping.argumentName,
        value: { source: "ROW_FIELD" as const, fieldName: value.fieldName },
      };
    });
    return {
      eventType: "DOUBLE_CLICK_ROW" as const,
      action: {
        type: "OPEN_DASHBOARD_LEVEL" as const,
        targetLevelKey: action.targetLevelKey,
        argumentMappings,
      },
    };
  });
}

export function rowFieldCompatible(
  field: ReportFieldDefinition,
  type: DashboardLevelArgument["type"],
): boolean {
  const declared = (field.type ?? "").toUpperCase();
  const detected = field.pgTypeId
    ? logicalTypeByOid(field.pgTypeId)
    : "UNKNOWN";
  const logical = declared && declared !== "UNKNOWN" ? declared : detected;
  if (type === "text" || type === "string")
    return logical === "TEXT" || logical === "UUID";
  if (type === "integer") return logical === "INTEGER" || logical === "DECIMAL";
  if (type === "decimal")
    return ["INTEGER", "DECIMAL", "MONEY", "PERCENT"].includes(logical);
  if (type === "boolean") return logical === "BOOLEAN" || logical === "INTEGER";
  if (type === "datetime") return logical === "DATETIME" || logical === "DATE";
  if (type === "uuid") return logical === "UUID" || logical === "TEXT";
  return logical === type.toUpperCase();
}

export function validateDashboardComponentEvents(
  input: unknown,
  componentType: string,
  fields: ReportFieldDefinition[],
  sourceLevel: EventLevel,
  levels: EventLevel[],
): DashboardComponentEvent[] | null {
  const events = dashboardComponentEvents(input);
  if (!events?.length) return events;
  if (componentType !== "TABLE")
    throw new BadRequestException("Eventos são suportados apenas em tabelas.");
  const event = events[0];
  const target = levels.find(
    (level) => level.key === event.action.targetLevelKey,
  );
  if (!target || target.sortOrder <= sourceLevel.sortOrder)
    throw new BadRequestException(
      "Destino do evento deve ser um nível posterior existente.",
    );
  const fieldsByName = new Map(fields.map((field) => [field.name, field]));
  const argsByName = new Map(
    target.arguments.map((argument) => [argument.name, argument]),
  );
  const mapped = new Set<string>();
  for (const mapping of event.action.argumentMappings) {
    const argument = argsByName.get(mapping.argumentName);
    if (!argument)
      throw new BadRequestException(
        `Argumento ${mapping.argumentName} não existe no nível de destino.`,
      );
    const field = fieldsByName.get(mapping.value.fieldName);
    if (!field)
      throw new BadRequestException(
        `Field ${mapping.value.fieldName} não existe na tabela.`,
      );
    if (!rowFieldCompatible(field, argument.type))
      throw new BadRequestException(
        `Field ${field.name} é incompatível com o argumento ${argument.name} (${argument.type}).`,
      );
    mapped.add(argument.name);
  }
  const missing = target.arguments.filter(
    (argument) => argument.required && !mapped.has(argument.name),
  );
  if (missing.length)
    throw new BadRequestException(
      `Mapeie os argumentos obrigatórios: ${missing.map((argument) => argument.name).join(", ")}.`,
    );
  return events;
}
