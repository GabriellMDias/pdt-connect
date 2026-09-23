import { Injectable } from '@nestjs/common';
import { DataDictionarySource } from '@prisma/client';
import { ReportDataSourceRegistry } from 'src/report-data-sources/report-data-source.registry';
import { humanizeDatabaseIdentifier } from 'src/report-data-sources/postgres-introspection.utils';

@Injectable()
export class DataDictionaryIntrospectionService {
  constructor(private readonly sources: ReportDataSourceRegistry) {}

  listSchemas(source: DataDictionarySource) {
    return this.sources.get(source).listSchemas();
  }

  listObjects(source: DataDictionarySource, schemaName: string) {
    return this.sources.get(source).listObjects(schemaName);
  }

  async preview(
    source: DataDictionarySource,
    schemaName: string,
    objectName: string,
  ) {
    const result = await this.sources
      .get(source)
      .introspectObject(schemaName, objectName);

    return {
      ...result,
      suggestedLabel: humanizeDatabaseIdentifier(result.objectName),
      fields: result.fields.map((field) => ({
        ...field,
        suggestedLabel: humanizeDatabaseIdentifier(field.columnName),
      })),
    };
  }
}
