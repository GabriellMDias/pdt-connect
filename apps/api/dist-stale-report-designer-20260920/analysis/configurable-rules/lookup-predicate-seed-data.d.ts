import { type LookupPredicateResultDefinition, type LookupPredicateRuleDefinition } from './lookup-predicate-dsl';
export type LookupPredicateSeedRule = {
    code: string;
    name: string;
    description: string;
    groupName: string;
    executionOrder: number;
    definition: LookupPredicateRuleDefinition;
    resultDefinition: LookupPredicateResultDefinition;
};
export declare const LOOKUP_PREDICATE_SEED_RULES: LookupPredicateSeedRule[];
