import { DataDictionaryRelationType } from '@prisma/client';
import type { IntrospectedRelation } from 'src/report-data-sources/report-data-source.types';
import type { DictionaryAnnotations, PrismaDictionaryManifest } from './prisma-dictionary.types';

/** Known credential columns never become lookup values, even with visible=true. */
export function isSensitiveDictionaryField(model: string, field: string, metadata: DictionaryAnnotations = {}) {
  if (/(password|senha|secret|segredo|token|credential|credencial|privatekey|apikey|connectionstring|databaseurl)/i.test(field.replace(/[^a-z0-9]/gi, ''))) return true;
  if (metadata.sensitive !== undefined) return metadata.sensitive;
  // Configuration payloads and authored scripts can contain credentials without a revealing column name.
  return /^(ParameterValue|DbScript|CodeJob|DbScriptRun|CodeJobRun)$/i.test(model)
    && /^(value|config|params|parameters|script|sql|sqlText|code|body|result|output|error|message|details|payload|log)$/i.test(field);
}

export function schemaMetadata(metadata: DictionaryAnnotations): { label?: string; description?: string } {
  return {
    ...(metadata.label === undefined ? {} : { label: metadata.label }),
    ...(metadata.description === undefined ? {} : { description: metadata.description }),
  };
}

export function prismaDictionaryRelations(manifest: PrismaDictionaryManifest, defaultSchema: string): IntrospectedRelation[] {
  const byName = new Map(manifest.models.map((model) => [model.name, model]));
  return manifest.models.flatMap((model) => model.relations.flatMap((relation) => {
    const target = byName.get(relation.targetModel);
    if (!target || !relation.from.length || relation.from.length !== relation.to.length) return [];
    const fieldPairs = relation.from.map((name, index) => ({
      sourceColumnName: model.fields.find((field) => field.name === name)?.columnName,
      targetColumnName: target.fields.find((field) => field.name === relation.to[index])?.columnName,
    }));
    if (fieldPairs.some((pair) => !pair.sourceColumnName || !pair.targetColumnName)) return [];
    return [{
      name: relation.name,
      sourceSchemaName: model.schemaName ?? defaultSchema,
      sourceObjectName: model.objectName,
      targetSchemaName: target.schemaName ?? defaultSchema,
      targetObjectName: target.objectName,
      fieldPairs: fieldPairs as IntrospectedRelation['fieldPairs'],
      relationType: relation.oneToOne ? DataDictionaryRelationType.ONE_TO_ONE : DataDictionaryRelationType.MANY_TO_ONE,
    }];
  }));
}
