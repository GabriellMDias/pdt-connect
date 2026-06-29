import type {
  SpedAnalysisContext,
  SpedAnalysisIssue,
  SpedAnalysisResultPayload,
} from '../contracts/sped-analysis.contract';
import {
  buildIssue,
  buildItemRows,
  matchesConditionGroup,
  resolveItemField,
} from './configurable-rule-runtime';
import {
  validateReportProjectionRule,
  type ReportProjectionOutputFieldPath,
} from './report-projection-dsl';

export class ReportProjectionEvaluator {
  evaluate(
    definitionInput: unknown,
    resultDefinitionInput: unknown,
    context: SpedAnalysisContext,
  ): SpedAnalysisResultPayload {
    const rule = validateReportProjectionRule(
      definitionInput,
      resultDefinitionInput,
    );
    const rows = buildItemRows(context);
    const outputRows: SpedAnalysisIssue[] = [];

    for (const row of rows) {
      const matches =
        !rule.definition.when ||
        matchesConditionGroup(rule.definition.when, (field) =>
          resolveItemField(field, row),
        );

      if (!matches) continue;

      outputRows.push(
        buildIssue<ReportProjectionOutputFieldPath>(
          rule.resultDefinition.rowFields,
          (field) => resolveItemField(field as ReportProjectionOutputFieldPath, row),
        ),
      );
    }

    return {
      fields: rule.resultDefinition.fields,
      errors: outputRows,
      summary: {
        totalNotas: context.notas.size,
        notasComErro: 0,
        totalLinhas: outputRows.length,
        reportProjection: true,
      },
    };
  }
}
