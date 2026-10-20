import { Injectable, Logger, OnApplicationBootstrap, ServiceUnavailableException, Optional } from '@nestjs/common';
import { BackupCoordinationService } from '../backup/backup-coordination.service';
import { DataDictionaryLogicalType, DataDictionarySource, Prisma } from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { humanizeDatabaseIdentifier, inferLogicalType } from 'src/report-data-sources/postgres-introspection.utils';
import { DataDictionaryRelationsService } from './data-dictionary-relations.service';
import { prismaDictionary } from './generated/prisma-dictionary';
import type { DictionaryCatalogColumn, PrismaDictionaryManifest } from './prisma-dictionary.types';
import { isSensitiveDictionaryField, prismaDictionaryRelations, schemaMetadata } from './prisma-dictionary.utils';

// Fixed catalog SELECT; models/schemas are bind values, never interpolated identifiers.
export const PRISMA_DICTIONARY_CATALOG_SQL = `
  SELECT n.nspname AS "schemaName", c.relname AS "objectName",
    CASE WHEN c.relkind IN ('v','m') THEN 'VIEW' ELSE 'TABLE' END AS "objectType",
    a.attname AS "columnName", pg_catalog.format_type(a.atttypid, a.atttypmod) AS "databaseType",
    NOT a.attnotnull AS "nullable", (a.attnum - 1)::int AS "displayOrder",
    EXISTS (SELECT 1 FROM pg_catalog.pg_constraint pk
      WHERE pk.conrelid = c.oid AND pk.contype = 'p' AND a.attnum = ANY(pk.conkey)) AS "primaryKey"
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid
  WHERE n.nspname = ANY($1::text[]) AND c.relname = ANY($2::text[])
    AND c.relkind IN ('r','p','v','m') AND a.attnum > 0 AND NOT a.attisdropped
  ORDER BY n.nspname, c.relname, a.attnum
`;

type SyncResult = { entities: number; fields: number; relations: number; unavailableModels: number };
type SyncStatus = {
  state: 'idle' | 'running' | 'success' | 'error';
  lastStartedAt: string | null;
  lastFinishedAt: string | null;
  result?: SyncResult;
  error?: string;
};

@Injectable()
export class PrismaDictionarySyncService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PrismaDictionarySyncService.name);
  private inFlight?: Promise<SyncStatus>;
  private current: SyncStatus = { state: 'idle', lastStartedAt: null, lastFinishedAt: null };

  constructor(private readonly prisma: PrismaService, private readonly relations: DataDictionaryRelationsService, @Optional() private readonly coordination?: BackupCoordinationService) {}

  async onApplicationBootstrap() {
    try { await this.synchronize(); } catch { /* Detailed, sanitized status is available to administrators. */ }
  }

  status(): SyncStatus { return { ...this.current }; }

  synchronize(): Promise<SyncStatus> {
    if (this.inFlight) return this.inFlight;
    this.current = { state: 'running', lastStartedAt: new Date().toISOString(), lastFinishedAt: null };
    const action = () => this.reconcile(prismaDictionary as PrismaDictionaryManifest);
    this.inFlight = (this.coordination ? this.coordination.withShared(action) : action())
      .then((result) => {
        this.current = { ...this.current, state: 'success', result, lastFinishedAt: new Date().toISOString() };
        this.logger.log({ action: 'dataDictionaryPrismaSync', ...result });
        return this.status();
      })
      .catch((error: unknown) => {
        // Do not log raw driver errors: they can contain URLs, credentials or values.
        const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : 'SYNC_FAILED';
        const message = ['P2021', 'P2022'].includes(code)
          ? 'Aplique as migrations do Dicionário de Dados e tente sincronizar novamente.'
          : 'Não foi possível sincronizar o Dicionário com o Prisma. Verifique o banco e tente novamente.';
        this.current = { ...this.current, state: 'error', error: message, lastFinishedAt: new Date().toISOString() };
        this.logger.error({ action: 'dataDictionaryPrismaSyncFailed', code });
        throw new ServiceUnavailableException(message);
      })
      .finally(() => { this.inFlight = undefined; });
    return this.inFlight;
  }

  /** Public to support isolated integration tests against the same reconciliation path. */
  async reconcile(manifest: PrismaDictionaryManifest): Promise<SyncResult> {
    if (manifest.version !== 1 || !manifest.models.length) throw new Error('Invalid dictionary manifest');
    return this.prisma.$transaction(async (tx) => {
      // Serializes replicas and explicit refresh/import while keeping all metadata writes atomic.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(76421831)::text`;
      const [row] = await tx.$queryRaw<Array<{ schema: string }>>`SELECT current_schema() AS schema`;
      const defaultSchema = row?.schema ?? 'public';
      const columns = await tx.$queryRawUnsafe<DictionaryCatalogColumn[]>(
        PRISMA_DICTIONARY_CATALOG_SQL,
        [...new Set(manifest.models.map((model) => model.schemaName ?? defaultSchema))],
        manifest.models.map((model) => model.objectName),
      );
      const objects = new Map<string, DictionaryCatalogColumn[]>();
      const key = (schema: string, object: string) => JSON.stringify([schema, object]);
      for (const column of columns) {
        const objectKey = key(column.schemaName, column.objectName);
        const objectColumns = objects.get(objectKey) ?? [];
        objectColumns.push(column);
        objects.set(objectKey, objectColumns);
      }
      const existing = await tx.dataDictionaryEntity.findMany({ where: { source: DataDictionarySource.PDT_CONNECT }, include: { fields: true } });
      const seen = new Set<number>();
      const result: SyncResult = { entities: 0, fields: 0, relations: 0, unavailableModels: 0 };

      for (const model of manifest.models) {
        const schemaName = model.schemaName ?? defaultSchema;
        const physical = objects.get(key(schemaName, model.objectName)) ?? [];
        const prior = existing.find((entity) => entity.prismaModel === model.name)
          ?? existing.find((entity) => entity.schemaName === schemaName && entity.objectName === model.objectName
            && (!entity.prismaModel || !manifest.models.some((current) => current.name === entity.prismaModel)));
        if (!physical.length && !prior) { result.unavailableModels++; continue; }
        const annotations = schemaMetadata(model.metadata);
        const physicalNames = { source: DataDictionarySource.PDT_CONNECT, schemaName, objectName: model.objectName };
        const entityData = {
          ...physicalNames,
          objectType: physical[0]?.objectType ?? prior?.objectType ?? 'TABLE' as const,
          prismaModel: model.name,
          schemaMetadata: annotations,
          isPresent: physical.length > 0,
          ...annotations,
        };
        const entity = prior
          ? (changed(prior, entityData) ? await tx.dataDictionaryEntity.update({ where: { id: prior.id }, data: entityData }) : prior)
          : await tx.dataDictionaryEntity.create({ data: { ...entityData, label: annotations.label ?? humanizeDatabaseIdentifier(model.name) } });
        seen.add(entity.id);
        if (!physical.length) result.unavailableModels++;
        else result.entities++;
        const seenFields = new Set<number>();
        for (const field of model.fields) {
          const detected = physical.find((column) => column.columnName === field.columnName);
          const oldField = prior?.fields.find((item) => item.prismaField === field.name)
            ?? prior?.fields.find((item) => item.columnName === field.columnName
              && (!item.prismaField || !model.fields.some((current) => current.name === item.prismaField)));
          if (!detected && !oldField) continue;
          const fieldAnnotations = schemaMetadata(field.metadata);
          const sensitivity = { sensitive: field.metadata.sensitive ?? model.metadata.sensitive };
          const sensitive = isSensitiveDictionaryField(model.name, field.name, sensitivity)
            || isSensitiveDictionaryField(model.name, field.columnName, sensitivity);
          const data = {
            columnName: field.columnName,
            prismaField: field.name,
            schemaMetadata: fieldAnnotations,
            sensitive,
            isPresent: !!detected,
            ...(detected ? { databaseType: detected.databaseType, nullable: detected.nullable, primaryKey: detected.primaryKey } : {}),
            ...fieldAnnotations,
            ...(sensitive ? { visible: false, searchable: false, filterable: false, sortable: false } : {}),
          };
          let id: number;
          if (oldField) {
            if (changed(oldField, data)) await tx.dataDictionaryField.update({ where: { id: oldField.id }, data });
            id = oldField.id;
          } else {
            const logicalType = field.isList ? DataDictionaryLogicalType.JSON : inferLogicalType(detected!.databaseType);
            const isJson = logicalType === DataDictionaryLogicalType.JSON;
            const created = await tx.dataDictionaryField.create({ data: {
              entityId: entity.id, databaseType: detected!.databaseType, nullable: detected!.nullable,
              label: fieldAnnotations.label ?? humanizeDatabaseIdentifier(field.name),
              logicalType, displayOrder: detected!.displayOrder,
              visible: !sensitive, searchable: !sensitive && logicalType === DataDictionaryLogicalType.TEXT,
              filterable: !sensitive && !isJson, sortable: !sensitive && !isJson,
              ...data,
            } });
            id = created.id;
          }
          seenFields.add(id);
          if (detected) result.fields++;
        }
        const absent = prior?.fields.filter((field) => field.isPresent && !seenFields.has(field.id)).map((field) => field.id) ?? [];
        if (absent.length) await tx.dataDictionaryField.updateMany({ where: { id: { in: absent } }, data: { isPresent: false } });
      }
      const absentEntities = existing.filter((entity) => entity.prismaModel && !seen.has(entity.id)).map((entity) => entity.id);
      if (absentEntities.length) {
        await tx.dataDictionaryEntity.updateMany({ where: { id: { in: absentEntities } }, data: { isPresent: false } });
        await tx.dataDictionaryField.updateMany({ where: { entityId: { in: absentEntities } }, data: { isPresent: false } });
      }
      await this.relations.sync(tx, DataDictionarySource.PDT_CONNECT, prismaDictionaryRelations(manifest, defaultSchema), undefined, 'PRISMA');
      result.relations = await tx.dataDictionaryRelation.count({ where: { origin: 'PRISMA', isPresent: true, sourceEntity: { source: DataDictionarySource.PDT_CONNECT } } });
      return result;
    }, { maxWait: 15_000, timeout: 120_000 });
  }
}

function changed(existing: object, values: object): boolean {
  return Object.entries(values).some(([key, value]) => JSON.stringify(existing[key]) !== JSON.stringify(value));
}
