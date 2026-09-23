import { BadRequestException } from "@nestjs/common";
import type { ReportParameterDefinition } from "./report-layout.types";
import { extractParameters, normalizeSql } from "./report-sql.service";

/** Option SQL is parameterless; store scope requires explicit VALUE semantics. */
export function validateSqlParameterDefinition(
  definition: ReportParameterDefinition,
) {
  if (definition.source !== "SQL") return;
  if (!["select", "multiSelect"].includes(definition.type))
    throw new BadRequestException(
      "A origem SQL exige Seleção única ou Seleção múltipla.",
    );
  const options = definition.sqlOptions;
  if (
    !options ||
    !["VRMASTER", "PDT_CONNECT"].includes(options.dataSource) ||
    typeof options.sqlText !== "string"
  )
    throw new BadRequestException(
      "Informe a fonte de dados e a SQL das opções.",
    );
  const sql = normalizeSql(options.sqlText);
  if (
    options.valueSemantic !== undefined &&
    options.valueSemantic !== "STORE_ID"
  )
    throw new BadRequestException("Semântica do valor das opções inválida.");
  if (extractParameters(sql).length)
    throw new BadRequestException(
      "A SQL das opções não aceita parâmetros. Retorne as colunas VALUE e LABEL.",
    );
  return { dataSource: options.dataSource, sqlText: sql };
}

export function optionAliases(fields: Array<{ name: string }>) {
  const value = fields.filter((field) => field.name.toUpperCase() === "VALUE");
  const label = fields.filter((field) => field.name.toUpperCase() === "LABEL");
  if (fields.length !== 2 || value.length !== 1 || label.length !== 1)
    throw new BadRequestException(
      "A SQL das opções deve retornar exatamente as colunas VALUE e LABEL.",
    );
  return {
    value: `"${value[0].name.replaceAll('"', '""')}"`,
    label: `"${label[0].name.replaceAll('"', '""')}"`,
  };
}
