import { ConfigService } from "@nestjs/config";
import { ReportDataSourceRegistry } from "src/report-data-sources/report-data-source.registry";
import { DataDictionarySource } from "@prisma/client";
import { QueryParameterDto } from "./dto/report-builder.dto";
export type CompiledReportSql = {
    text: string;
    values: unknown[];
    parameterNames: string[];
};
export declare class ReportSqlService {
    private readonly sources;
    private readonly config;
    constructor(sources: ReportDataSourceRegistry, config: ConfigService);
    validate(sql: string): {
        ok: true;
        sqlText: string;
        parameterNames: string[];
    };
    compile(sql: string, definitions: QueryParameterDto[]): CompiledReportSql;
    execute(source: DataDictionarySource, sql: string, parameters: QueryParameterDto[], limit?: number): Promise<import("../report-data-sources/report-data-source.types").ReadOnlyQueryResult>;
}
export declare function normalizeSql(input: string): string;
export declare function extractParameters(sql: string): string[];
