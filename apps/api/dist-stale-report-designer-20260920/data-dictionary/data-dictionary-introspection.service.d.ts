import { DataDictionarySource } from '@prisma/client';
import { ReportDataSourceRegistry } from 'src/report-data-sources/report-data-source.registry';
export declare class DataDictionaryIntrospectionService {
    private readonly sources;
    constructor(sources: ReportDataSourceRegistry);
    listSchemas(source: DataDictionarySource): Promise<string[]>;
    listObjects(source: DataDictionarySource, schemaName: string): Promise<import("../report-data-sources/report-data-source.types").IntrospectedObject[]>;
    preview(source: DataDictionarySource, schemaName: string, objectName: string): Promise<{
        suggestedLabel: string;
        fields: {
            suggestedLabel: string;
            columnName: string;
            databaseType: string;
            logicalType: import(".prisma/client").DataDictionaryLogicalType;
            nullable: boolean;
            primaryKey: boolean;
            displayOrder: number;
        }[];
        schemaName: string;
        objectName: string;
        objectType: import(".prisma/client").DataDictionaryObjectType;
        source: DataDictionarySource;
    }>;
}
