"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataDictionaryService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../db/prisma/prisma.service");
const postgres_introspection_utils_1 = require("../report-data-sources/postgres-introspection.utils");
const data_dictionary_introspection_service_1 = require("./data-dictionary-introspection.service");
const relationInclude = {
    sourceEntity: { select: { id: true, label: true, source: true } },
    sourceField: { select: { id: true, columnName: true, label: true } },
    targetEntity: { select: { id: true, label: true, source: true } },
    targetField: { select: { id: true, columnName: true, label: true } },
};
let DataDictionaryService = class DataDictionaryService {
    constructor(prisma, introspection) {
        this.prisma = prisma;
        this.introspection = introspection;
    }
    listEntities(query) {
        const search = query.search?.trim();
        return this.prisma.dataDictionaryEntity.findMany({
            where: {
                ...(query.source ? { source: query.source } : {}),
                ...(query.active === undefined ? {} : { active: query.active }),
                ...(search
                    ? {
                        OR: [
                            { label: { contains: search, mode: 'insensitive' } },
                            { schemaName: { contains: search, mode: 'insensitive' } },
                            { objectName: { contains: search, mode: 'insensitive' } },
                        ],
                    }
                    : {}),
            },
            include: { _count: { select: { fields: true } } },
            orderBy: [{ source: 'asc' }, { label: 'asc' }],
        });
    }
    async getEntity(id) {
        const entity = await this.prisma.dataDictionaryEntity.findUnique({
            where: { id },
            include: {
                fields: { orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }] },
                sourceRelations: { include: relationInclude, orderBy: { name: 'asc' } },
                targetRelations: { include: relationInclude, orderBy: { name: 'asc' } },
            },
        });
        if (!entity)
            throw new common_1.NotFoundException('Entidade não encontrada.');
        return entity;
    }
    async importEntity(dto) {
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
            throw new common_1.ConflictException('Esta tabela ou view já foi importada para o Dicionário de Dados.');
        }
        const preview = await this.introspection.preview(dto.source, dto.schemaName, dto.objectName);
        const detectedColumns = new Set(preview.fields.map((field) => field.columnName));
        const overrides = new Map();
        for (const field of dto.fields ?? []) {
            if (!detectedColumns.has(field.columnName)) {
                throw new common_1.BadRequestException(`A coluna ${field.columnName} não pertence ao objeto introspectado.`);
            }
            if (overrides.has(field.columnName)) {
                throw new common_1.BadRequestException(`A coluna ${field.columnName} foi informada mais de uma vez.`);
            }
            overrides.set(field.columnName, field);
        }
        const created = await this.prisma.dataDictionaryEntity.create({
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
                        const isJson = logicalType === client_1.DataDictionaryLogicalType.JSON;
                        return {
                            columnName: field.columnName,
                            label: override?.label?.trim() ||
                                (0, postgres_introspection_utils_1.humanizeDatabaseIdentifier)(field.columnName),
                            description: normalizeNullableText(override?.description),
                            databaseType: field.databaseType,
                            logicalType,
                            nullable: field.nullable,
                            primaryKey: field.primaryKey,
                            visible: override?.visible ?? true,
                            searchable: override?.searchable ??
                                logicalType === client_1.DataDictionaryLogicalType.TEXT,
                            filterable: override?.filterable ?? !isJson,
                            sortable: override?.sortable ?? !isJson,
                            defaultFormat: normalizeNullableText(override?.defaultFormat),
                            displayOrder: override?.displayOrder ?? field.displayOrder,
                        };
                    }),
                },
            },
            select: { id: true },
        });
        return this.getEntity(created.id);
    }
    async updateEntity(id, dto) {
        await this.assertEntityExists(id);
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
    async updateField(id, dto) {
        const existing = await this.prisma.dataDictionaryField.findUnique({
            where: { id },
            select: { id: true, entityId: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Campo não encontrado.');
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
                ...(dto.searchable === undefined
                    ? {}
                    : { searchable: dto.searchable }),
                ...(dto.filterable === undefined
                    ? {}
                    : { filterable: dto.filterable }),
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
    listRelations(query) {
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
            orderBy: [{ sourceEntityId: 'asc' }, { name: 'asc' }],
        });
    }
    async createRelation(dto) {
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
    async updateRelation(id, dto) {
        const existing = await this.prisma.dataDictionaryRelation.findUnique({
            where: { id },
        });
        if (!existing)
            throw new common_1.NotFoundException('Relação não encontrada.');
        const merged = { ...existing, ...dto };
        await this.validateRelationEndpoints(merged);
        if (merged.sourceEntityId !== existing.sourceEntityId ||
            (dto.name !== undefined && dto.name.trim() !== existing.name)) {
            await this.assertRelationNameAvailable(merged.sourceEntityId, merged.name, id);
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
    async validateRelationEndpoints(args) {
        const [sourceEntity, targetEntity, sourceField, targetField] = await this.prisma.$transaction([
            this.prisma.dataDictionaryEntity.findUnique({
                where: { id: args.sourceEntityId },
                select: { id: true, source: true },
            }),
            this.prisma.dataDictionaryEntity.findUnique({
                where: { id: args.targetEntityId },
                select: { id: true, source: true },
            }),
            this.prisma.dataDictionaryField.findUnique({
                where: { id: args.sourceFieldId },
                select: { id: true, entityId: true },
            }),
            this.prisma.dataDictionaryField.findUnique({
                where: { id: args.targetFieldId },
                select: { id: true, entityId: true },
            }),
        ]);
        if (!sourceEntity || !targetEntity || !sourceField || !targetField) {
            throw new common_1.BadRequestException('Entidade ou campo informado para a relação não existe.');
        }
        if (sourceField.entityId !== sourceEntity.id ||
            targetField.entityId !== targetEntity.id) {
            throw new common_1.BadRequestException('Os campos da relação devem pertencer às entidades informadas.');
        }
        if (sourceEntity.source !== targetEntity.source) {
            throw new common_1.BadRequestException('Relações entre fontes diferentes não são suportadas nesta versão.');
        }
    }
    async assertEntityExists(id) {
        const entity = await this.prisma.dataDictionaryEntity.findUnique({
            where: { id },
            select: { id: true },
        });
        if (!entity)
            throw new common_1.NotFoundException('Entidade não encontrada.');
    }
    async assertRelationNameAvailable(sourceEntityId, name, ignoreId) {
        const existing = await this.prisma.dataDictionaryRelation.findFirst({
            where: {
                sourceEntityId,
                name: name.trim(),
                ...(ignoreId ? { id: { not: ignoreId } } : {}),
            },
            select: { id: true },
        });
        if (existing) {
            throw new common_1.ConflictException('Já existe uma relação com este nome na entidade de origem.');
        }
    }
};
exports.DataDictionaryService = DataDictionaryService;
exports.DataDictionaryService = DataDictionaryService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        data_dictionary_introspection_service_1.DataDictionaryIntrospectionService])
], DataDictionaryService);
function normalizeNullableText(value) {
    if (value === undefined)
        return undefined;
    if (value === null)
        return null;
    const normalized = value.trim();
    return normalized || null;
}
//# sourceMappingURL=data-dictionary.service.js.map