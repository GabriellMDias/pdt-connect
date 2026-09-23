import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DataDictionaryLogicalType, Prisma } from "@prisma/client";
import { PrismaService } from "src/db/prisma/prisma.service";
import { humanizeDatabaseIdentifier } from "src/report-data-sources/postgres-introspection.utils";
import { DataDictionaryIntrospectionService } from "./data-dictionary-introspection.service";
import { DataDictionaryRelationsService } from "./data-dictionary-relations.service";
import { isSensitiveDictionaryField } from "./prisma-dictionary.utils";
import {
  CreateDataDictionaryRelationDto,
  ImportDataDictionaryEntityDto,
  ListDataDictionaryEntitiesDto,
  ListDataDictionaryRelationsDto,
  UpdateDataDictionaryEntityDto,
  UpdateDataDictionaryFieldDto,
  UpdateDataDictionaryRelationDto,
} from "./dto/data-dictionary.dto";

const relationInclude = {
  sourceEntity: { select: { id: true, label: true, source: true } },
  sourceField: { select: { id: true, columnName: true, label: true } },
  targetEntity: { select: { id: true, label: true, source: true } },
  targetField: { select: { id: true, columnName: true, label: true } },
} satisfies Prisma.DataDictionaryRelationInclude;

@Injectable()
export class DataDictionaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly introspection: DataDictionaryIntrospectionService,
    private readonly relations: DataDictionaryRelationsService,
  ) {}

  listEntities(query: ListDataDictionaryEntitiesDto) {
    const search = query.search?.trim();
    return this.prisma.dataDictionaryEntity.findMany({
      where: {
        ...(query.source ? { source: query.source } : {}),
        ...(query.active === undefined ? {} : { active: query.active }),
        ...(search
          ? {
              OR: [
                { label: { contains: search, mode: "insensitive" } },
                { schemaName: { contains: search, mode: "insensitive" } },
                { objectName: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: { _count: { select: { fields: true } } },
      orderBy: [{ source: "asc" }, { label: "asc" }],
    });
  }

  async getEntity(id: number) {
    const entity = await this.prisma.dataDictionaryEntity.findUnique({
      where: { id },
      include: {
        fields: { orderBy: [{ displayOrder: "asc" }, { id: "asc" }] },
        sourceRelations: { include: relationInclude, orderBy: { name: "asc" } },
        targetRelations: { include: relationInclude, orderBy: { name: "asc" } },
      },
    });
    if (!entity) throw new NotFoundException("Entidade não encontrada.");
    return entity;
  }

  async importEntity(dto: ImportDataDictionaryEntityDto) {
    const existing = await this.prisma.dataDictionaryEntity.findUnique({
      where: {
        source_schemaName_objectName: {
          source: dto.source,
          schemaName: dto.schemaName,
          objectName: dto.objectName,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        "Esta tabela ou view já foi importada para o Dicionário de Dados.",
      );
    }

    // A confirmação sempre reintrospecta a fonte. Nomes e estrutura enviados
    // pelo navegador nunca são usados como fonte de verdade física.
    const preview = await this.introspection.preview(
      dto.source,
      dto.schemaName,
      dto.objectName,
    );
    const detectedColumns = new Set(
      preview.fields.map((field) => field.columnName),
    );
    const overrides = new Map<string, NonNullable<typeof dto.fields>[number]>();
    for (const field of dto.fields ?? []) {
      if (!detectedColumns.has(field.columnName)) {
        throw new BadRequestException(
          `A coluna ${field.columnName} não pertence ao objeto introspectado.`,
        );
      }
      if (overrides.has(field.columnName)) {
        throw new BadRequestException(
          `A coluna ${field.columnName} foi informada mais de uma vez.`,
        );
      }
      overrides.set(field.columnName, field);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(76421831)::text`;
      const entity = await tx.dataDictionaryEntity.create({
        data: {
          source: preview.source,
          schemaName: preview.schemaName,
          objectName: preview.objectName,
          objectType: preview.objectType,
          label: dto.label.trim(),
          description: normalizeNullableText(dto.description),
          active: dto.active ?? true,
          fields: {
            create: preview.fields.map((field) => {
              const override = overrides.get(field.columnName);
              const logicalType = override?.logicalType ?? field.logicalType;
              const isJson = logicalType === DataDictionaryLogicalType.JSON;
              const sensitive = isSensitiveDictionaryField(
                preview.objectName,
                field.columnName,
              );
              return {
                columnName: field.columnName,
                label:
                  override?.label?.trim() ||
                  humanizeDatabaseIdentifier(field.columnName),
                description: normalizeNullableText(override?.description),
                databaseType: field.databaseType,
                logicalType,
                nullable: field.nullable,
                primaryKey: field.primaryKey,
                sensitive,
                visible: !sensitive && (override?.visible ?? true),
                searchable:
                  !sensitive &&
                  (override?.searchable ??
                    logicalType === DataDictionaryLogicalType.TEXT),
                filterable: !sensitive && (override?.filterable ?? !isJson),
                sortable: !sensitive && (override?.sortable ?? !isJson),
                defaultFormat: normalizeNullableText(override?.defaultFormat),
                displayOrder: override?.displayOrder ?? field.displayOrder,
              };
            }),
          },
        },
        select: { id: true },
      });
      await this.relations.sync(
        tx,
        preview.source,
        preview.relations ?? [],
        preview,
      );
      return entity;
    });

    return this.getEntity(created.id);
  }

  async refreshEntity(id: number) {
    const entity = await this.prisma.dataDictionaryEntity.findUnique({
      where: { id },
      include: { fields: true },
    });
    if (!entity) throw new NotFoundException("Entidade não encontrada.");
    let preview: Awaited<
      ReturnType<DataDictionaryIntrospectionService["preview"]>
    >;
    try {
      preview = await this.introspection.preview(
        entity.source,
        entity.schemaName,
        entity.objectName,
      );
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(76421831)::text`;
        await tx.dataDictionaryEntity.update({
          where: { id },
          data: { isPresent: false },
        });
        await tx.dataDictionaryField.updateMany({
          where: { entityId: id },
          data: { isPresent: false },
        });
        await tx.dataDictionaryRelation.updateMany({
          where: {
            origin: { not: "MANUAL" },
            OR: [{ sourceEntityId: id }, { targetEntityId: id }],
          },
          data: { isPresent: false },
        });
      });
      return this.getEntity(id);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(76421831)::text`;
      await tx.dataDictionaryEntity.update({
        where: { id },
        data: { objectType: preview.objectType, isPresent: true },
      });
      await tx.dataDictionaryField.updateMany({
        where: {
          entityId: id,
          columnName: {
            notIn: preview.fields.map((field) => field.columnName),
          },
        },
        data: { isPresent: false },
      });
      for (const field of preview.fields) {
        const existing = entity.fields.find(
          (item) => item.columnName === field.columnName,
        );
        const sensitive =
          existing?.sensitive ||
          isSensitiveDictionaryField(
            entity.prismaModel ?? entity.objectName,
            field.columnName,
          );
        const physical = {
          databaseType: field.databaseType,
          nullable: field.nullable,
          primaryKey: field.primaryKey,
          isPresent: true,
          ...(sensitive
            ? {
                sensitive: true,
                visible: false,
                searchable: false,
                filterable: false,
                sortable: false,
              }
            : {}),
        };
        if (existing)
          await tx.dataDictionaryField.update({
            where: { id: existing.id },
            data: physical,
          });
        else
          await tx.dataDictionaryField.create({
            data: {
              ...physical,
              entityId: id,
              columnName: field.columnName,
              label: humanizeDatabaseIdentifier(field.columnName),
              logicalType: field.logicalType,
              displayOrder: field.displayOrder,
              visible: !sensitive,
              searchable:
                !sensitive &&
                field.logicalType === DataDictionaryLogicalType.TEXT,
              filterable:
                !sensitive &&
                field.logicalType !== DataDictionaryLogicalType.JSON,
              sortable:
                !sensitive &&
                field.logicalType !== DataDictionaryLogicalType.JSON,
            },
          });
      }
      await this.relations.sync(
        tx,
        entity.source,
        preview.relations ?? [],
        preview,
      );
    });
    return this.getEntity(id);
  }

  async updateEntity(id: number, dto: UpdateDataDictionaryEntityDto) {
    const entity = await this.prisma.dataDictionaryEntity.findUnique({
      where: { id },
      select: { schemaMetadata: true },
    });
    if (!entity) throw new NotFoundException("Entidade não encontrada.");
    assertSchemaMetadataEdits(entity.schemaMetadata, dto);
    await this.prisma.dataDictionaryEntity.update({
      where: { id },
      data: {
        ...(dto.label === undefined ? {} : { label: dto.label.trim() }),
        ...(dto.description === undefined
          ? {}
          : { description: normalizeNullableText(dto.description) }),
        ...(dto.active === undefined ? {} : { active: dto.active }),
      },
    });
    return this.getEntity(id);
  }

  async updateField(id: number, dto: UpdateDataDictionaryFieldDto) {
    const existing = await this.prisma.dataDictionaryField.findUnique({
      where: { id },
      select: {
        id: true,
        entityId: true,
        schemaMetadata: true,
        sensitive: true,
      },
    });
    if (!existing) throw new NotFoundException("Campo não encontrado.");
    assertSchemaMetadataEdits(existing.schemaMetadata, dto);
    if (
      existing.sensitive &&
      [dto.visible, dto.searchable, dto.filterable, dto.sortable].some(
        (value) => value === true,
      )
    ) {
      throw new BadRequestException(
        "Campos sensíveis definidos pelo schema não podem ser disponibilizados para relatórios.",
      );
    }

    await this.prisma.dataDictionaryField.update({
      where: { id },
      data: {
        ...(dto.label === undefined ? {} : { label: dto.label.trim() }),
        ...(dto.description === undefined
          ? {}
          : { description: normalizeNullableText(dto.description) }),
        ...(dto.logicalType === undefined
          ? {}
          : { logicalType: dto.logicalType }),
        ...(dto.visible === undefined ? {} : { visible: dto.visible }),
        ...(dto.searchable === undefined ? {} : { searchable: dto.searchable }),
        ...(dto.filterable === undefined ? {} : { filterable: dto.filterable }),
        ...(dto.sortable === undefined ? {} : { sortable: dto.sortable }),
        ...(dto.defaultFormat === undefined
          ? {}
          : { defaultFormat: normalizeNullableText(dto.defaultFormat) }),
        ...(dto.displayOrder === undefined
          ? {}
          : { displayOrder: dto.displayOrder }),
      },
    });

    return this.getEntity(existing.entityId);
  }

  listRelations(query: ListDataDictionaryRelationsDto) {
    return this.prisma.dataDictionaryRelation.findMany({
      where: query.entityId
        ? {
            OR: [
              { sourceEntityId: query.entityId },
              { targetEntityId: query.entityId },
            ],
          }
        : undefined,
      include: relationInclude,
      orderBy: [{ sourceEntityId: "asc" }, { name: "asc" }],
    });
  }

  async createRelation(dto: CreateDataDictionaryRelationDto) {
    await this.validateRelationEndpoints(dto);
    await this.assertRelationNameAvailable(dto.sourceEntityId, dto.name);

    return this.prisma.dataDictionaryRelation.create({
      data: {
        ...dto,
        name: dto.name.trim(),
        active: dto.active ?? true,
      },
      include: relationInclude,
    });
  }

  async updateRelation(id: number, dto: UpdateDataDictionaryRelationDto) {
    const existing = await this.prisma.dataDictionaryRelation.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException("Relação não encontrada.");
    if (
      existing.origin !== "MANUAL" &&
      Object.keys(dto).some((key) => key !== "active")
    ) {
      throw new BadRequestException(
        "A estrutura de relações detectadas automaticamente é definida pela fonte.",
      );
    }

    const merged = { ...existing, ...dto };
    await this.validateRelationEndpoints(merged);
    if (
      merged.sourceEntityId !== existing.sourceEntityId ||
      (dto.name !== undefined && dto.name.trim() !== existing.name)
    ) {
      await this.assertRelationNameAvailable(
        merged.sourceEntityId,
        merged.name,
        id,
      );
    }

    return this.prisma.dataDictionaryRelation.update({
      where: { id },
      data: {
        ...(dto.name === undefined ? {} : { name: dto.name.trim() }),
        ...(dto.sourceEntityId === undefined
          ? {}
          : { sourceEntityId: dto.sourceEntityId }),
        ...(dto.sourceFieldId === undefined
          ? {}
          : { sourceFieldId: dto.sourceFieldId }),
        ...(dto.targetEntityId === undefined
          ? {}
          : { targetEntityId: dto.targetEntityId }),
        ...(dto.targetFieldId === undefined
          ? {}
          : { targetFieldId: dto.targetFieldId }),
        ...(dto.relationType === undefined
          ? {}
          : { relationType: dto.relationType }),
        ...(dto.active === undefined ? {} : { active: dto.active }),
      },
      include: relationInclude,
    });
  }

  private async validateRelationEndpoints(args: {
    sourceEntityId: number;
    sourceFieldId: number;
    targetEntityId: number;
    targetFieldId: number;
  }) {
    const [sourceEntity, targetEntity, sourceField, targetField] =
      await this.prisma.$transaction([
        this.prisma.dataDictionaryEntity.findUnique({
          where: { id: args.sourceEntityId },
          select: { id: true, source: true, isPresent: true },
        }),
        this.prisma.dataDictionaryEntity.findUnique({
          where: { id: args.targetEntityId },
          select: { id: true, source: true, isPresent: true },
        }),
        this.prisma.dataDictionaryField.findUnique({
          where: { id: args.sourceFieldId },
          select: {
            id: true,
            entityId: true,
            isPresent: true,
            sensitive: true,
          },
        }),
        this.prisma.dataDictionaryField.findUnique({
          where: { id: args.targetFieldId },
          select: {
            id: true,
            entityId: true,
            isPresent: true,
            sensitive: true,
          },
        }),
      ]);

    if (!sourceEntity || !targetEntity || !sourceField || !targetField) {
      throw new BadRequestException(
        "Entidade ou campo informado para a relação não existe.",
      );
    }
    if (sourceField.sensitive || targetField.sensitive)
      throw new BadRequestException(
        "Campos sensíveis não podem ser usados em relações para relatórios.",
      );
    if (
      sourceEntity.isPresent === false ||
      targetEntity.isPresent === false ||
      sourceField.isPresent === false ||
      targetField.isPresent === false
    )
      throw new BadRequestException(
        "Os objetos da relação não estão presentes na fonte.",
      );
    if (
      sourceField.entityId !== sourceEntity.id ||
      targetField.entityId !== targetEntity.id
    ) {
      throw new BadRequestException(
        "Os campos da relação devem pertencer às entidades informadas.",
      );
    }
    if (sourceEntity.source !== targetEntity.source) {
      throw new BadRequestException(
        "Relações entre fontes diferentes não são suportadas nesta versão.",
      );
    }
  }

  private async assertEntityExists(id: number) {
    const entity = await this.prisma.dataDictionaryEntity.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!entity) throw new NotFoundException("Entidade não encontrada.");
  }

  private async assertRelationNameAvailable(
    sourceEntityId: number,
    name: string,
    ignoreId?: number,
  ) {
    const existing = await this.prisma.dataDictionaryRelation.findFirst({
      where: {
        sourceEntityId,
        name: name.trim(),
        ...(ignoreId ? { id: { not: ignoreId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        "Já existe uma relação com este nome na entidade de origem.",
      );
    }
  }
}

function assertSchemaMetadataEdits(
  metadata: Prisma.JsonValue | null,
  dto: { label?: string; description?: string | null },
) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
    return;
  for (const key of ["label", "description"] as const) {
    if (
      typeof metadata[key] === "string" &&
      dto[key] !== undefined &&
      normalizeNullableText(dto[key]) !==
        normalizeNullableText(metadata[key] as string)
    ) {
      throw new BadRequestException(
        `O atributo ${key} é definido pelas anotações do schema Prisma.`,
      );
    }
  }
}

function normalizeNullableText(value: string | null | undefined) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const normalized = value.trim();
  return normalized || null;
}
