import {
  DataDictionaryLogicalType,
  DataDictionaryObjectType,
  DataDictionarySource,
  DataDictionaryRelationType,
} from "@prisma/client";

export type IntrospectedObject = {
  schemaName: string;
  objectName: string;
  objectType: DataDictionaryObjectType;
};

export type IntrospectedField = {
  columnName: string;
  databaseType: string;
  logicalType: DataDictionaryLogicalType;
  nullable: boolean;
  primaryKey: boolean;
  displayOrder: number;
};

export type IntrospectedEntity = IntrospectedObject & {
  source: DataDictionarySource;
  fields: IntrospectedField[];
  relations?: IntrospectedRelation[];
};

export type IntrospectedRelation = {
  name: string;
  sourceSchemaName: string;
  sourceObjectName: string;
  targetSchemaName: string;
  targetObjectName: string;
  fieldPairs: Array<{ sourceColumnName: string; targetColumnName: string }>;
  relationType: DataDictionaryRelationType;
};

export type ReadOnlyQueryResult = {
  rows: Record<string, unknown>[];
  fields: Array<{ name: string; dataTypeId: number }>;
};

export interface ReportDataSourceAdapter {
  consumeReadOnly(
    sql: string,
    values: unknown[],
    consume: (batch: ReadOnlyQueryResult) => Promise<void>,
    signal?: AbortSignal,
  ): Promise<void>;
  readonly source: DataDictionarySource;
  listSchemas(): Promise<string[]>;
  listObjects(schemaName: string): Promise<IntrospectedObject[]>;
  introspectObject(
    schemaName: string,
    objectName: string,
  ): Promise<IntrospectedEntity>;
  executeReadOnly(
    sql: string,
    values: unknown[],
    limit: number,
    timeoutMs: number,
    maxRows?: number,
  ): Promise<ReadOnlyQueryResult>;
}
