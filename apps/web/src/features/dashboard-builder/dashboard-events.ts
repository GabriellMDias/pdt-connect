import type { ReportField } from "../report-builder/types";
import type {
  Component,
  DashboardComponentEvent,
  DashboardLevelArgumentType,
  Level,
} from "./api";

export function rowFieldCompatible(
  field: ReportField,
  type: DashboardLevelArgumentType,
): boolean {
  const logical = field.type.toUpperCase();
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

export function defaultOpenLevelEvent(
  target: Level,
  fields: ReportField[],
): DashboardComponentEvent {
  return {
    eventType: "DOUBLE_CLICK_ROW",
    action: {
      type: "OPEN_DASHBOARD_LEVEL",
      targetLevelKey: target.key,
      argumentMappings: (target.arguments ?? []).flatMap((argument) => {
        const field = fields.find(
          (candidate) =>
            candidate.name === argument.name &&
            rowFieldCompatible(candidate, argument.type),
        );
        return field
          ? [
              {
                argumentName: argument.name,
                value: { source: "ROW_FIELD" as const, fieldName: field.name },
              },
            ]
          : [];
      }),
    },
  };
}

export function eventValidationErrors(
  event: DashboardComponentEvent,
  component: Component,
  source: Level,
  levels: Level[],
): string[] {
  const errors: string[] = [];
  const target = levels.find(
    (item) => item.key === event.action.targetLevelKey,
  );
  if (!target || target.sortOrder <= source.sortOrder)
    return ["Escolha um nível de destino posterior."];
  const mapped = new Set<string>();
  for (const mapping of event.action.argumentMappings) {
    const argument = (target.arguments ?? []).find(
      (item) => item.name === mapping.argumentName,
    );
    const field = component.fields.find(
      (item) => item.name === mapping.value.fieldName,
    );
    if (!argument)
      errors.push(`Argumento ${mapping.argumentName} não existe no destino.`);
    else if (!field)
      errors.push(`Field ${mapping.value.fieldName} não existe na tabela.`);
    else if (!rowFieldCompatible(field, argument.type))
      errors.push(
        `Field ${field.name} é incompatível com ${argument.name} (${argument.type}).`,
      );
    mapped.add(mapping.argumentName);
  }
  for (const argument of target.arguments ?? [])
    if (argument.required && !mapped.has(argument.name))
      errors.push(`Mapeie o argumento obrigatório ${argument.name}.`);
  return errors;
}

export function doubleClickTransition(
  component: Component,
  source: Level,
  levels: Level[],
): { target: Level; event: DashboardComponentEvent | null } | null {
  if (component.type !== "TABLE") return null;
  if (component.events === null || component.events === undefined) {
    const ordered = [...levels].sort(
      (left, right) => left.sortOrder - right.sortOrder,
    );
    const index = ordered.findIndex((item) => item.key === source.key);
    const target = ordered[index + 1];
    return target ? { target, event: null } : null;
  }
  const event = component.events.find(
    (item) =>
      item.eventType === "DOUBLE_CLICK_ROW" &&
      item.action.type === "OPEN_DASHBOARD_LEVEL",
  );
  const target = levels.find(
    (item) => item.key === event?.action.targetLevelKey,
  );
  return event && target && target.sortOrder > source.sortOrder
    ? { target, event }
    : null;
}
