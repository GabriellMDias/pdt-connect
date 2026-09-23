import { type AggregateReconciliationResultDefinition, type AggregateReconciliationRuleDefinition } from './aggregate-reconciliation-dsl';
export type AggregateReconciliationSeedRule = {
    code: string;
    name: string;
    description: string;
    groupName: string;
    executionOrder: number;
    definition: AggregateReconciliationRuleDefinition;
    resultDefinition: AggregateReconciliationResultDefinition;
};
export declare const AGGREGATE_RECONCILIATION_SEED_RULES: AggregateReconciliationSeedRule[];
