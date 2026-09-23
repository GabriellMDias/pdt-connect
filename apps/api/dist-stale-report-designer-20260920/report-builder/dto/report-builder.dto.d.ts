import { DataDictionarySource } from "@prisma/client";
export declare class CreateReportDto {
    key: string;
    name: string;
    description?: string;
    dataSource: DataDictionarySource;
    controlAccess?: boolean;
}
export declare class SaveDraftDto {
    revision: number;
    sqlText: string;
    pageConfig: Record<string, unknown>;
    layout: Record<string, unknown>;
    parameters: unknown[];
    fields: unknown[];
    variables: unknown[];
    groups: unknown[];
}
export declare class QueryParameterDto {
    name: string;
    type: string;
    required?: boolean;
    defaultValue?: unknown;
    sampleValue?: unknown;
}
export declare class ReportQueryDto {
    sqlText: string;
    parameters: QueryParameterDto[];
    limit?: number;
}
