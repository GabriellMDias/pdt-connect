import { type ReportProjectionResultDefinition, type ReportProjectionRuleDefinition } from './report-projection-dsl';
export type ReportProjectionSeedRule = {
    code: string;
    name: string;
    description: string;
    groupName: string;
    executionOrder: number;
    definition: ReportProjectionRuleDefinition;
    resultDefinition: ReportProjectionResultDefinition;
};
export declare const REPORT_PROJECTION_SEED_RULES: ReportProjectionSeedRule[];
