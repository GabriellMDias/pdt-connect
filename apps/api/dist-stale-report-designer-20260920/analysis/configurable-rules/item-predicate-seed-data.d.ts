import { type ItemPredicateResultDefinition, type ItemPredicateRuleDefinition } from './item-predicate-dsl';
export type ItemPredicateSeedRule = {
    code: string;
    name: string;
    description: string;
    groupName: string;
    executionOrder: number;
    definition: ItemPredicateRuleDefinition;
    resultDefinition: ItemPredicateResultDefinition;
};
export declare const ITEM_PREDICATE_SEED_RULES: ItemPredicateSeedRule[];
