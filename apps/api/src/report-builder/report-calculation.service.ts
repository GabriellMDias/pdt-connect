import { BadRequestException, Injectable } from "@nestjs/common";
import type {
  ReportBandDefinition,
  ReportGroupDefinition,
  ReportRow,
  ReportValue,
  ReportVariableDefinition,
} from "./report-layout.types";

export type RenderBlock = {
  band: ReportBandDefinition;
  row?: ReportRow;
  rows: ReportRow[];
  variables: Record<string, ReportValue>;
  groupName?: string;
};

export type CalculationResult = {
  rows: ReportRow[];
  reportVariables: Record<string, ReportValue>;
  blocks: RenderBlock[];
};

@Injectable()
export class ReportCalculationService {
  calculate(
    rows: ReportRow[],
    variables: ReportVariableDefinition[],
    groups: ReportGroupDefinition[],
    detailBand: ReportBandDefinition,
  ): CalculationResult {
    this.validateVariables(variables, groups);
    const enabledGroups = groups.filter(
      (group) => group.enabled !== false && group.name && group.fieldName,
    );
    const sortedRows = stableGroupSort(rows, enabledGroups);
    const reportVariables = aggregateVariables(
      variables.filter((variable) => variable.resetType === "report"),
      sortedRows,
    );
    const blocks: RenderBlock[] = [];

    const visit = (
      level: number,
      segment: ReportRow[],
      inherited: Record<string, ReportValue>,
    ) => {
      const group = enabledGroups[level];
      if (!group) {
        for (const row of segment)
          blocks.push({
            band: detailBand,
            row,
            rows: [row],
            variables: { ...reportVariables, ...inherited },
          });
        return;
      }
      for (const part of partition(segment, group.fieldName)) {
        const groupVariables = aggregateVariables(
          variables.filter(
            (variable) =>
              variable.resetType === "group" &&
              variable.resetGroupName === group.name,
          ),
          part.rows,
        );
        const scoped = { ...inherited, ...groupVariables };
        blocks.push({
          band: group.headerBand,
          row: part.rows[0],
          rows: part.rows,
          variables: { ...reportVariables, ...scoped },
          groupName: group.name,
        });
        visit(level + 1, part.rows, scoped);
        blocks.push({
          band: group.footerBand,
          row: part.rows[part.rows.length - 1],
          rows: part.rows,
          variables: { ...reportVariables, ...scoped },
          groupName: group.name,
        });
      }
    };

    visit(0, sortedRows, {});
    return { rows: sortedRows, reportVariables, blocks };
  }

  private validateVariables(
    variables: ReportVariableDefinition[],
    groups: ReportGroupDefinition[],
  ) {
    const groupNames = new Set(groups.map((group) => group.name));
    for (const variable of variables) {
      if (variable.resetType === "page")
        throw new BadRequestException(
          `A variável ${variable.name} usa reset por página, ainda não habilitado no Designer.`,
        );
      if (
        variable.resetType === "group" &&
        (!variable.resetGroupName || !groupNames.has(variable.resetGroupName))
      )
        throw new BadRequestException(
          `A variável ${variable.name} referencia um Group inexistente.`,
        );
      if (variable.calculation !== "count" && !variable.fieldName)
        throw new BadRequestException(
          `A variável ${variable.name} exige um Field para ${variable.calculation}.`,
        );
    }
  }
}

export function aggregateVariables(
  definitions: ReportVariableDefinition[],
  rows: ReportRow[],
): Record<string, ReportValue> {
  return Object.fromEntries(
    definitions.map((definition) => [
      definition.name,
      aggregate(definition, rows),
    ]),
  );
}

function aggregate(
  definition: ReportVariableDefinition,
  rows: ReportRow[],
): ReportValue {
  if (definition.calculation === "count")
    return definition.fieldName
      ? rows.filter((row) => row[definition.fieldName!] != null).length
      : rows.length;
  const values = rows
    .map((row) => row[definition.fieldName!])
    .filter((value) => value !== null && value !== undefined);
  if (!values.length) return null;
  if (definition.calculation === "sum" || definition.calculation === "avg") {
    const numbers = values.map((value) => Number(value));
    if (numbers.some((value) => !Number.isFinite(value)))
      throw new BadRequestException(
        `A variável ${definition.name} recebeu valor não numérico.`,
      );
    const sum = numbers.reduce((total, value) => total + value, 0);
    return definition.calculation === "avg" ? sum / numbers.length : sum;
  }
  return values.reduce((best, value) => {
    const comparison = compare(value, best);
    return definition.calculation === "min"
      ? comparison < 0
        ? value
        : best
      : comparison > 0
        ? value
        : best;
  }) as ReportValue;
}

export function stableGroupSort(
  rows: ReportRow[],
  groups: ReportGroupDefinition[],
) {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((left, right) => {
      for (const group of groups) {
        const result = compareGroupValues(
          left.row[group.fieldName],
          right.row[group.fieldName],
        );
        if (result) return group.sortDirection === "desc" ? -result : result;
      }
      return left.index - right.index;
    })
    .map(({ row }) => row);
}

function partition(rows: ReportRow[], fieldName: string) {
  const result: Array<{ value: unknown; rows: ReportRow[] }> = [];
  for (const row of rows) {
    const value = row[fieldName];
    const current = result[result.length - 1];
    if (!current || compareGroupValues(current.value, value) !== 0)
      result.push({ value, rows: [row] });
    else current.rows.push(row);
  }
  return result;
}

function compareGroupValues(left: unknown, right: unknown): number {
  if (left == null && right == null) return 0;
  const comparison = compare(left, right);
  if (comparison || left === right) return comparison;
  if (left instanceof Date && right instanceof Date) return 0;
  // Natural sorting must not merge different persisted group keys, such as
  // "01" and "1" or labels that differ only by case or accents.
  const leftKey = `${typeof left}:${String(left)}`;
  const rightKey = `${typeof right}:${String(right)}`;
  return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
}

function compare(left: unknown, right: unknown): number {
  if (left === right) return 0;
  if (left == null) return -1;
  if (right == null) return 1;
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber))
    return leftNumber - rightNumber;
  if (left instanceof Date || right instanceof Date)
    return new Date(String(left)).getTime() - new Date(String(right)).getTime();
  return String(left).localeCompare(String(right), "pt-BR", {
    numeric: true,
    sensitivity: "base",
  });
}
