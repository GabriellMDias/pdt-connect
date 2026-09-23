import { BadRequestException } from "@nestjs/common";
import type { ReportParameterDefinition } from "src/report-builder/report-layout.types";
import { ReportSqlService } from "src/report-builder/report-sql.service";
import { SaveDashboardDto } from "./dashboard.dto";
import { dashboardTableConfig } from "./dashboard-table.config";
import {
  dashboardTextConfig,
  dashboardTextParameterNames,
} from "./dashboard-text.config";
import {
  dashboardLevelArguments,
  levelArgumentDefinitions,
} from "./dashboard-level-arguments";
import { validateDashboardComponentEvents } from "./dashboard-component-events";
import { validateSqlParameterDefinition } from "src/report-builder/report-parameter-sql";

export function validateDashboardDefinition(
  dto: SaveDashboardDto,
  sql: ReportSqlService,
  publishing = false,
) {
  const names = new Set<string>();
  for (const parameter of dto.parameters) {
    if (
      typeof parameter.name !== "string" ||
      ["__proto__", "constructor", "prototype"].includes(parameter.name) ||
      !/^[A-Za-z_][A-Za-z0-9_]{0,79}$/.test(parameter.name) ||
      names.has(parameter.name)
    )
      throw new BadRequestException("Nome de parâmetro inválido ou duplicado.");
    names.add(parameter.name);
    for (const text of [
      parameter.label,
      parameter.placeholder,
      parameter.helpText,
    ]) {
      if (
        text !== undefined &&
        (typeof text !== "string" || text.length > 1000)
      )
        throw new BadRequestException("Texto de parâmetro inválido.");
    }
    if (
      parameter.required !== undefined &&
      typeof parameter.required !== "boolean"
    )
      throw new BadRequestException("Obrigatoriedade de parâmetro inválida.");
    if (
      ![
        "text",
        "string",
        "integer",
        "decimal",
        "boolean",
        "date",
        "dateRange",
        "datetime",
        "time",
        "uuid",
        "select",
        "multiSelect",
      ].includes(parameter.type)
    )
      throw new BadRequestException("Tipo de parâmetro não suportado.");
    if (
      parameter.source &&
      !["MANUAL", "STATIC", "DATA_DICTIONARY", "SQL"].includes(parameter.source)
    )
      throw new BadRequestException("Fonte de parâmetro inválida.");
    validateSqlParameterDefinition(parameter);
    if (
      parameter.source === "DATA_DICTIONARY" &&
      !["select", "multiSelect"].includes(parameter.type)
    )
      throw new BadRequestException(
        "Parameters do Data Dictionary devem ser select ou multiSelect.",
      );
    if (
      parameter.source === "DATA_DICTIONARY" &&
      ![
        parameter.dictionaryEntityId,
        parameter.valueFieldId,
        parameter.displayFieldId,
      ].every((v) => Number.isInteger(v) && Number(v) > 0)
    )
      throw new BadRequestException("Data Dictionary incompleto.");
    if (
      parameter.type === "dateRange" &&
      ![undefined, "MANUAL"].includes(parameter.source)
    )
      throw new BadRequestException(
        "Período de datas deve utilizar fonte manual.",
      );
    if (
      parameter.options &&
      (!Array.isArray(parameter.options) ||
        parameter.options.length > 500 ||
        parameter.options.some(
          (o) =>
            !o ||
            typeof o.label !== "string" ||
            (o.value !== null &&
              !["string", "number", "boolean"].includes(typeof o.value)),
        ))
    )
      throw new BadRequestException("Opções de parâmetro inválidas.");
  }
  const levelKeys = new Set<string>();
  const levelOrders = new Set<number>();
  const rootLevel = [...dto.levels].sort(
    (left, right) => left.sortOrder - right.sortOrder,
  )[0];
  const eventLevels = dto.levels.map((level) => ({
    key: level.key,
    sortOrder: level.sortOrder,
    arguments: dashboardLevelArguments(level.arguments),
  }));
  for (const level of dto.levels) {
    if (levelKeys.has(level.key))
      throw new BadRequestException("Nível duplicado.");
    if (levelOrders.has(level.sortOrder))
      throw new BadRequestException("Ordem de nível duplicada.");
    levelKeys.add(level.key);
    levelOrders.add(level.sortOrder);
    const levelArguments = dashboardLevelArguments(level.arguments);
    if (level.key === rootLevel?.key && levelArguments.length)
      throw new BadRequestException(
        "O nível Principal não pode receber argumentos de navegação. Use Parameters do Dashboard.",
      );
    const availableDefinitions = [
      ...dto.parameters,
      ...levelArgumentDefinitions(levelArguments),
    ];
    const availableNames = new Set(names);
    for (const argument of levelArguments) {
      if (availableNames.has(argument.name))
        throw new BadRequestException(
          "Argumento do nível conflita com um parâmetro do Dashboard.",
        );
      availableNames.add(argument.name);
    }
    const componentKeys = new Set<string>();
    for (const component of level.components) {
      validateDashboardComponentEvents(
        component.events,
        component.type,
        component.fields,
        {
          key: level.key,
          sortOrder: level.sortOrder,
          arguments: levelArguments,
        },
        eventLevels,
      );
      if (componentKeys.has(component.key))
        throw new BadRequestException("Componente duplicado no nível.");
      componentKeys.add(component.key);
      if (component.x + component.width > 12)
        throw new BadRequestException(
          "Componente ultrapassa a largura do canvas.",
        );
      const fieldNames = new Set<string>();
      for (const field of component.fields) {
        if (
          typeof field.name !== "string" ||
          !field.name ||
          fieldNames.has(field.name)
        )
          throw new BadRequestException("Field inválido ou duplicado.");
        fieldNames.add(field.name);
        if (field.type !== undefined && typeof field.type !== "string")
          throw new BadRequestException("Tipo de Field inválido.");
        if (field.visible !== undefined && typeof field.visible !== "boolean")
          throw new BadRequestException("Visibilidade de Field inválida.");
        if (
          field.pgTypeId !== undefined &&
          (!Number.isInteger(field.pgTypeId) || field.pgTypeId < 1)
        )
          throw new BadRequestException("OID de Field inválido.");
        if (
          field.format !== undefined &&
          !["", "currency", "percent"].includes(field.format)
        )
          throw new BadRequestException("Formato de Field não suportado.");
        if (field.label !== undefined && typeof field.label !== "string")
          throw new BadRequestException("Label de Field inválido.");
      }
      if (
        component.type === "TABLE" &&
        (publishing || component.sqlText.trim())
      ) {
        dashboardTableConfig(
          component.tableConfig,
          component.fields,
          publishing,
        );
        const referenced = sql.parameterNames(
          component.sqlText,
          availableDefinitions,
        );
        if (referenced.some((name) => !availableNames.has(name)))
          throw new BadRequestException(
            "SQL referencia parâmetro não cadastrado.",
          );
        if (publishing && !component.fields.length)
          throw new BadRequestException(
            "Detecte os Fields de todas as tabelas antes de publicar.",
          );
      }
      if (component.type === "TEXT") {
        try {
          dashboardTextConfig(component.textConfig);
          const referenced = dashboardTextParameterNames(component.text);
          if (referenced.some((name) => !availableNames.has(name)))
            throw new Error("Texto referencia parâmetro não cadastrado.");
        } catch (error) {
          throw new BadRequestException(
            error instanceof Error ? error.message : "Texto inválido.",
          );
        }
      }
    }
  }
  if (Buffer.byteLength(JSON.stringify(dto)) > 256_000)
    throw new BadRequestException("Dashboard excede o limite de metadata.");
}

export function parameterDefinitions(
  value: unknown,
): ReportParameterDefinition[] {
  return value as ReportParameterDefinition[];
}
