import { BadRequestException, Injectable, Optional } from "@nestjs/common";
import { PrismaService } from "src/db/prisma/prisma.service";
import { ReportDataSourceRegistry } from "src/report-data-sources/report-data-source.registry";
import { assertSafePostgresIdentifier } from "src/report-data-sources/postgres-introspection.utils";
import { convertParameterValue, ReportSqlService } from "./report-sql.service";
import {
  optionAliases,
  validateSqlParameterDefinition,
} from "./report-parameter-sql";
import type { ReportParameterDefinition } from "./report-layout.types";

@Injectable()
export class ReportParametersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sources: ReportDataSourceRegistry,
    @Optional() private readonly sql?: ReportSqlService,
  ) {}

  async resolve(
    definitions: ReportParameterDefinition[],
    input: Record<string, unknown>,
    userId: number,
    permissionCode?: string | null,
  ): Promise<Record<string, unknown>> {
    const known = new Set(definitions.map((definition) => definition.name));
    const unknown = Object.keys(input).filter((name) => !known.has(name));
    if (unknown.length)
      throw new BadRequestException(
        `Parâmetros não reconhecidos: ${unknown.join(", ")}.`,
      );

    const resolved: Record<string, unknown> = {};
    for (const definition of definitions) {
      const raw = hasOwn(input, definition.name)
        ? input[definition.name]
        : definition.defaultValue;
      if (isEmpty(raw)) {
        if (definition.required)
          throw new BadRequestException(
            `O parâmetro ${definition.label || definition.name} é obrigatório.`,
          );
        resolved[definition.name] =
          definition.type === "multiSelect" ? [] : null;
        continue;
      }
      const value = convertParameterValue(
        definition.name,
        definition.type,
        raw,
      );
      await this.validateAllowedValue(
        definition,
        value,
        userId,
        permissionCode,
      );
      resolved[definition.name] = value;
    }
    return resolved;
  }

  async options(
    definition: ReportParameterDefinition,
    userId: number,
    permissionCode?: string | null,
    search = "",
  ) {
    if (definition.source === "SQL")
      return (
        await this.optionsPage(definition, userId, permissionCode, search)
      ).items;
    if (definition.source === "STATIC" || definition.source === "MANUAL")
      return (definition.options ?? []).slice(0, 500);
    const dictionary = await this.dictionaryMetadata(definition);
    const allowedStoreIds = await this.allowedStoreIds(
      dictionary,
      userId,
      permissionCode,
    );
    if (allowedStoreIds && allowedStoreIds.length === 0) return [];

    const schema = quoteIdentifier(dictionary.entity.schemaName, "Schema");
    const object = quoteIdentifier(dictionary.entity.objectName, "Objeto");
    const value = quoteIdentifier(dictionary.valueField.columnName, "Campo");
    const display = quoteIdentifier(
      dictionary.displayField.columnName,
      "Campo de exibição",
    );
    const clauses: string[] = [];
    const values: unknown[] = [];
    const normalizedSearch = search.trim().slice(0, 120);
    if (normalizedSearch) {
      values.push(`%${normalizedSearch}%`);
      clauses.push(`${display}::text ILIKE $${values.length}`);
    }
    if (allowedStoreIds) {
      values.push(allowedStoreIds.map(String));
      clauses.push(`${value}::text = ANY($${values.length}::text[])`);
    }
    const sql = `
      SELECT ${value} AS value, ${display} AS label
      FROM ${schema}.${object}
      ${clauses.length ? `WHERE ${clauses.join(" AND ")}` : ""}
      ORDER BY ${display} ASC
    `;
    const result = await this.sources
      .get(dictionary.entity.source)
      .executeReadOnly(sql, values, 500, 5_000);
    return result.rows.map((row) => ({
      value: scalar(row.value),
      label: String(row.label ?? row.value ?? ""),
    }));
  }

  async optionsPage(
    definition: ReportParameterDefinition,
    userId: number,
    permissionCode?: string | null,
    search = "",
    offset = 0,
    limit = 100,
  ) {
    if (
      typeof search !== "string" ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > 100_000 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      throw new BadRequestException("Paginação de opções inválida.");
    const normalizedSearch = search.trim().slice(0, 120);
    if (
      definition.source !== "SQL" &&
      definition.source !== "DATA_DICTIONARY"
    ) {
      const items = (definition.options ?? []).filter(
        (item) =>
          !normalizedSearch ||
          item.label
            .toLocaleLowerCase()
            .includes(normalizedSearch.toLocaleLowerCase()),
      );
      return {
        items: items.slice(offset, offset + limit),
        hasMore: items.length > offset + limit,
      };
    }
    let from: string;
    let value: string;
    let label: string;
    let source: "VRMASTER" | "PDT_CONNECT";
    const values: unknown[] = [];
    const clauses: string[] = [];
    if (definition.source === "SQL") {
      const query = await this.sqlOptionQuery(definition);
      ({ from, value, label, source } = query);
      const allowed = await this.sqlAllowedStoreIds(
        definition,
        userId,
        permissionCode,
      );
      if (allowed && !allowed.length) return { items: [], hasMore: false };
      if (allowed) {
        values.push(allowed.map(String));
        clauses.push(`${value}::text = ANY($${values.length}::text[])`);
      }
    } else {
      const dictionary = await this.dictionaryMetadata(definition);
      const allowed = await this.allowedStoreIds(
        dictionary,
        userId,
        permissionCode,
      );
      if (allowed && !allowed.length) return { items: [], hasMore: false };
      source = dictionary.entity.source;
      from = `${quoteIdentifier(dictionary.entity.schemaName, "Schema")}.${quoteIdentifier(dictionary.entity.objectName, "Objeto")}`;
      value = quoteIdentifier(dictionary.valueField.columnName, "Campo");
      label = quoteIdentifier(
        dictionary.displayField.columnName,
        "Campo de exibição",
      );
      if (allowed) {
        values.push(allowed.map(String));
        clauses.push(`${value}::text = ANY($${values.length}::text[])`);
      }
    }
    if (normalizedSearch) {
      values.push(`%${normalizedSearch.replace(/[\\%_]/g, "\\$&")}%`);
      clauses.push(
        `(${label}::text ILIKE $${values.length} OR ${value}::text ILIKE $${values.length})`,
      );
    }
    clauses.push(`${value} IS NOT NULL`);
    values.push(limit + 1, offset);
    const result = await this.sources
      .get(source)
      .executeReadOnly(
        `SELECT DISTINCT ${value} AS value, ${label}::text AS label FROM ${from} WHERE ${clauses.join(" AND ")} ORDER BY label ASC NULLS LAST, value ASC LIMIT $${values.length - 1} OFFSET $${values.length}`,
        values,
        limit + 1,
        5_000,
      );
    return {
      items: result.rows.slice(0, limit).map((row) => ({
        value: scalar(row.value),
        label: String(row.label ?? row.value ?? ""),
      })),
      hasMore: result.rows.length > limit,
    };
  }

  async selectedOptions(
    definition: ReportParameterDefinition,
    userId: number,
    permissionCode: string | null | undefined,
    selected: unknown,
  ) {
    if (
      !Array.isArray(selected) ||
      selected.length > 500 ||
      selected.some(
        (value) =>
          !["string", "number", "boolean"].includes(typeof value) ||
          String(value).length > 256,
      )
    )
      throw new BadRequestException("Valores de opções inválidos.");
    if (!selected.length) return [];
    const selectedValues = [...new Set(selected.map(String))];
    if (definition.source !== "SQL" && definition.source !== "DATA_DICTIONARY")
      return (definition.options ?? []).filter((option) =>
        selectedValues.includes(String(option.value)),
      );

    let from: string;
    let value: string;
    let label: string;
    let source: "VRMASTER" | "PDT_CONNECT";
    let allowed: number[] | null;
    if (definition.source === "SQL") {
      const query = await this.sqlOptionQuery(definition);
      ({ from, value, label, source } = query);
      allowed = await this.sqlAllowedStoreIds(definition, userId, permissionCode);
    } else {
      const dictionary = await this.dictionaryMetadata(definition);
      allowed = await this.allowedStoreIds(dictionary, userId, permissionCode);
      source = dictionary.entity.source;
      from = `${quoteIdentifier(dictionary.entity.schemaName, "Schema")}.${quoteIdentifier(dictionary.entity.objectName, "Objeto")}`;
      value = quoteIdentifier(dictionary.valueField.columnName, "Campo");
      label = quoteIdentifier(dictionary.displayField.columnName, "Campo de exibição");
    }
    if (allowed && !allowed.length) return [];
    const clauses = [`${value}::text = ANY($1::text[])`];
    const values: unknown[] = [selectedValues];
    if (allowed) {
      values.push(allowed.map(String));
      clauses.push(`${value}::text = ANY($2::text[])`);
    }
    const result = await this.sources
      .get(source)
      .executeReadOnly(
        `SELECT DISTINCT ${value} AS value, ${label}::text AS label FROM ${from} WHERE ${clauses.join(" AND ")}`,
        values,
        selectedValues.length,
        5_000,
      );
    return result.rows.map((row) => ({
      value: scalar(row.value),
      label: String(row.label ?? row.value ?? ""),
    }));
  }

  private async sqlOptionQuery(definition: ReportParameterDefinition) {
    const options = validateSqlParameterDefinition(definition)!;
    const compiled = this.sql?.compileValues(options.sqlText, [], {}) ?? {
      text: options.sqlText,
      values: [],
    };
    const from = `(${compiled.text}\n) AS parameter_options`;
    const metadata = await this.sources
      .get(options.dataSource)
      .executeReadOnly(
        `SELECT * FROM ${from} LIMIT 0`,
        compiled.values,
        1,
        5_000,
      );
    return {
      from,
      ...optionAliases(metadata.fields),
      source: options.dataSource,
    };
  }

  private async validateAllowedValue(
    definition: ReportParameterDefinition,
    value: unknown,
    userId: number,
    permissionCode?: string | null,
  ) {
    const values = (Array.isArray(value) ? value : [value]).map(String);
    if (definition.source === "SQL") {
      const allowed = await this.sqlAllowedStoreIds(
        definition,
        userId,
        permissionCode,
      );
      if (allowed && values.some((item) => !allowed.map(String).includes(item)))
        throw new BadRequestException("O parâmetro contém loja sem permissão.");
      if (values.length > 500)
        throw new BadRequestException(
          "Selecione no máximo 500 opções por parâmetro.",
        );
      const query = await this.sqlOptionQuery(definition);
      const result = await this.sources
        .get(query.source)
        .executeReadOnly(
          `SELECT DISTINCT ${query.value}::text AS value FROM ${query.from} WHERE ${query.value}::text = ANY($1::text[])`,
          [values],
          values.length + 1,
          5_000,
        );
      const found = new Set(result.rows.map((row) => String(row.value)));
      if (values.some((item) => !found.has(item)))
        throw new BadRequestException(
          `O parâmetro ${definition.label || definition.name} contém uma opção inválida.`,
        );
      return;
    }
    if (
      definition.source === "STATIC" ||
      (definition.source === "MANUAL" && definition.options?.length)
    ) {
      const allowed = new Set(
        (definition.options ?? []).map((option) => String(option.value)),
      );
      if (values.some((item) => !allowed.has(item)))
        throw new BadRequestException(
          `O parâmetro ${definition.label || definition.name} contém uma opção inválida.`,
        );
      return;
    }
    if (definition.source !== "DATA_DICTIONARY") return;

    const dictionary = await this.dictionaryMetadata(definition);
    const allowedStoreIds = await this.allowedStoreIds(
      dictionary,
      userId,
      permissionCode,
    );
    if (
      allowedStoreIds &&
      values.some((item) => !allowedStoreIds.includes(Number(item)))
    )
      throw new BadRequestException(
        `O parâmetro ${definition.label || definition.name} contém loja não autorizada.`,
      );

    const schema = quoteIdentifier(dictionary.entity.schemaName, "Schema");
    const object = quoteIdentifier(dictionary.entity.objectName, "Objeto");
    const column = quoteIdentifier(dictionary.valueField.columnName, "Campo");
    const result = await this.sources
      .get(dictionary.entity.source)
      .executeReadOnly(
        `SELECT ${column} AS value FROM ${schema}.${object} WHERE ${column}::text = ANY($1::text[])`,
        [values],
        Math.min(values.length + 1, 50_000),
        5_000,
      );
    const found = new Set(result.rows.map((row) => String(row.value)));
    if (values.some((item) => !found.has(item)))
      throw new BadRequestException(
        `O parâmetro ${definition.label || definition.name} contém registro inexistente ou inativo.`,
      );
  }

  private async dictionaryMetadata(definition: ReportParameterDefinition) {
    if (
      !definition.dictionaryEntityId ||
      !definition.valueFieldId ||
      !definition.displayFieldId
    )
      throw new BadRequestException(
        `O parâmetro ${definition.label || definition.name} possui Data Dictionary incompleto.`,
      );
    const entity = await this.prisma.dataDictionaryEntity.findFirst({
      where: {
        id: definition.dictionaryEntityId,
        active: true,
        isPresent: true,
      },
      include: {
        fields: {
          where: {
            id: { in: [definition.valueFieldId, definition.displayFieldId] },
            visible: true,
            isPresent: true,
            sensitive: false,
          },
        },
      },
    });
    const valueField = entity?.fields.find(
      (field) => field.id === definition.valueFieldId,
    );
    const displayField = entity?.fields.find(
      (field) => field.id === definition.displayFieldId,
    );
    if (
      !entity ||
      entity.isPresent === false ||
      !valueField ||
      !displayField ||
      valueField.isPresent === false ||
      displayField.isPresent === false ||
      valueField.sensitive ||
      displayField.sensitive
    )
      throw new BadRequestException(
        `O parâmetro ${definition.label || definition.name} referencia metadado inativo ou inválido.`,
      );
    return { entity, valueField, displayField };
  }

  private sqlAllowedStoreIds(
    definition: ReportParameterDefinition,
    userId: number,
    permissionCode?: string | null,
  ): Promise<number[] | null> {
    if (definition.sqlOptions?.valueSemantic !== "STORE_ID")
      return Promise.resolve(null);
    return this.allowedStoreIds(
      {
        entity: { objectName: "Store", prismaModel: "Store" },
        valueField: { columnName: "id", prismaField: "id" },
      },
      userId,
      permissionCode,
    );
  }

  private async allowedStoreIds(
    dictionary: {
      entity: { objectName: string; prismaModel?: string | null };
      valueField: { columnName: string; prismaField?: string | null };
    },
    userId: number,
    permissionCode?: string | null,
  ): Promise<number[] | null> {
    const { entity, valueField } = dictionary;
    const isStore = entity.prismaModel
      ? entity.prismaModel === "Store"
      : /^(store|stores|loja|lojas)$/i.test(entity.objectName);
    if (!isStore || userId === 0) return null;
    if (!permissionCode) return null;
    const permission = await this.prisma.permission.findUnique({
      where: { code: permissionCode },
      select: { useStorePermission: true },
    });
    if (!permission?.useStorePermission) return null;
    const isStoreId =
      entity.prismaModel === "Store"
        ? valueField.prismaField === "id"
        : valueField.columnName === "id";
    if (!isStoreId)
      throw new BadRequestException(
        "Parâmetros de loja com permissão por loja devem usar o identificador da loja.",
      );
    const grants = await this.prisma.userPermission.findMany({
      where: { userId, permission: { code: permissionCode } },
      select: { storeId: true },
    });
    if (grants.some((grant) => grant.storeId === null)) return null;
    return grants
      .map((grant) => grant.storeId)
      .filter((storeId): storeId is number => storeId !== null);
  }
}

function quoteIdentifier(value: string, label: string) {
  try {
    assertSafePostgresIdentifier(value, label);
  } catch (error) {
    throw new BadRequestException(
      error instanceof Error ? error.message : `${label} inválido.`,
    );
  }
  return `"${value.replaceAll('"', '""')}"`;
}

function hasOwn(value: object, key: string) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isEmpty(value: unknown) {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    "start" in value &&
    "end" in value
  )
    return !String(value.start ?? "") && !String(value.end ?? "");
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

function scalar(value: unknown): string | number | boolean | null {
  if (value === null) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value;
  return String(value ?? "");
}
