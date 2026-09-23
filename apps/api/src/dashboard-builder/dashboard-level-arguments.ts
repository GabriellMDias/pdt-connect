import { BadRequestException } from "@nestjs/common";
import type { ReportParameterDefinition } from "src/report-builder/report-layout.types";

export const DASHBOARD_LEVEL_ARGUMENT_TYPES = [
  "text",
  "string",
  "integer",
  "decimal",
  "boolean",
  "date",
  "datetime",
  "time",
  "uuid",
] as const;

export type DashboardLevelArgumentType =
  (typeof DASHBOARD_LEVEL_ARGUMENT_TYPES)[number];

export type DashboardLevelArgument = {
  name: string;
  type: DashboardLevelArgumentType;
  required: boolean;
};

const safeName = /^[A-Za-z_][A-Za-z0-9_]{0,79}$/;
const blockedNames = new Set(["__proto__", "constructor", "prototype"]);

export function dashboardLevelArguments(
  value: unknown,
): DashboardLevelArgument[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 30)
    throw new BadRequestException("Argumentos do nível inválidos.");
  const names = new Set<string>();
  return value.map((raw) => {
    if (!raw || typeof raw !== "object")
      throw new BadRequestException("Argumento do nível inválido.");
    const argument = raw as Record<string, unknown>;
    if (
      typeof argument.name !== "string" ||
      blockedNames.has(argument.name) ||
      !safeName.test(argument.name) ||
      names.has(argument.name)
    )
      throw new BadRequestException(
        "Nome de argumento do nível inválido ou duplicado.",
      );
    if (
      typeof argument.type !== "string" ||
      !DASHBOARD_LEVEL_ARGUMENT_TYPES.includes(
        argument.type as DashboardLevelArgumentType,
      )
    )
      throw new BadRequestException("Tipo de argumento do nível inválido.");
    if (typeof argument.required !== "boolean")
      throw new BadRequestException(
        "Obrigatoriedade de argumento do nível inválida.",
      );
    names.add(argument.name);
    return {
      name: argument.name,
      type: argument.type as DashboardLevelArgumentType,
      required: argument.required,
    };
  });
}

export function levelArgumentDefinitions(
  value: unknown,
): ReportParameterDefinition[] {
  return dashboardLevelArguments(value).map((argument) => ({
    ...argument,
    label: argument.name,
    source: "MANUAL",
  }));
}
