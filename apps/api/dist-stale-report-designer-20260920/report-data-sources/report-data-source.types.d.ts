import { DataDictionaryLogicalType, DataDictionaryObjectType, DataDictionarySource } from "@prisma/client";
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
};
export type ReadOnlyQueryResult = {
    rows: Record<string, unknown>[];
    fields: Array<{
        name: string;
        dataTypeId: number;
    }>;
};
export interface ReportDataSourceAdapter {
    readonly source: DataDictionarySource;
    listSchemas(): Promise<string[]>;
    listObjects(schemaName: string): Promise<IntrospectedObject[]>;
    introspectObject(schemaName: string, objectName: string): Promise<IntrospectedEntity>;
    executeReadOnly(sql: string, values: unknown[], limit: number, timeoutMs: number): Promise<ReadOnlyQueryResult>;
}
