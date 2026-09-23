import { DataDictionarySource } from "@prisma/client";
import { PoolClient } from "pg";
import { IntrospectedEntity, IntrospectedObject, ReadOnlyQueryResult, ReportDataSourceAdapter } from "./report-data-source.types";
export declare abstract class PostgresCatalogAdapter implements ReportDataSourceAdapter {
    abstract readonly source: DataDictionarySource;
    protected abstract readonly allowedSchemas: string[];
    protected abstract withClient<T>(callback: (client: PoolClient) => Promise<T>): Promise<T>;
    private readOnly;
    listSchemas(): Promise<string[]>;
    listObjects(schemaName: string): Promise<IntrospectedObject[]>;
    introspectObject(schemaName: string, objectName: string): Promise<IntrospectedEntity>;
    executeReadOnly(sql: string, values: unknown[], limit: number, timeoutMs: number): Promise<ReadOnlyQueryResult>;
    private assertAllowedSchema;
}
