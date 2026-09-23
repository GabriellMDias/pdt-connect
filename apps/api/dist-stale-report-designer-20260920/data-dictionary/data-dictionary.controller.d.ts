import { DataDictionaryIntrospectionService } from './data-dictionary-introspection.service';
import { DataDictionaryService } from './data-dictionary.service';
import { CreateDataDictionaryRelationDto, ImportDataDictionaryEntityDto, IntrospectionPreviewDto, ListDataDictionaryEntitiesDto, ListDataDictionaryRelationsDto, ObjectsQueryDto, SourceQueryDto, UpdateDataDictionaryEntityDto, UpdateDataDictionaryFieldDto, UpdateDataDictionaryRelationDto } from './dto/data-dictionary.dto';
export declare class DataDictionaryController {
    private readonly service;
    private readonly introspection;
    constructor(service: DataDictionaryService, introspection: DataDictionaryIntrospectionService);
    listSchemas(query: SourceQueryDto): Promise<string[]>;
    listObjects(query: ObjectsQueryDto): Promise<import("../report-data-sources/report-data-source.types").IntrospectedObject[]>;
    preview(dto: IntrospectionPreviewDto): Promise<{
        suggestedLabel: string;
        fields: {
            suggestedLabel: string;
            columnName: string;
            databaseType: string;
            logicalType: import(".prisma/client").DataDictionaryLogicalType;
            nullable: boolean;
            primaryKey: boolean;
            displayOrder: number;
        }[];
        schemaName: string;
        objectName: string;
        objectType: import(".prisma/client").DataDictionaryObjectType;
        source: import(".prisma/client").DataDictionarySource;
    }>;
    listEntities(query: ListDataDictionaryEntitiesDto): import(".prisma/client").Prisma.PrismaPromise<({
        _count: {
            fields: number;
        };
    } & {
        id: number;
        description: string | null;
        label: string;
        updatedAt: Date;
        createdAt: Date;
        source: import(".prisma/client").$Enums.DataDictionarySource;
        active: boolean;
        schemaName: string;
        objectName: string;
        objectType: import(".prisma/client").$Enums.DataDictionaryObjectType;
    })[]>;
    importEntity(dto: ImportDataDictionaryEntityDto): Promise<{
        fields: {
            id: number;
            description: string | null;
            label: string;
            nullable: boolean;
            updatedAt: Date;
            createdAt: Date;
            visible: boolean;
            entityId: number;
            columnName: string;
            databaseType: string;
            logicalType: import(".prisma/client").$Enums.DataDictionaryLogicalType;
            primaryKey: boolean;
            searchable: boolean;
            filterable: boolean;
            sortable: boolean;
            defaultFormat: string | null;
            displayOrder: number;
        }[];
        sourceRelations: ({
            sourceField: {
                id: number;
                label: string;
                columnName: string;
            };
            sourceEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetField: {
                id: number;
                label: string;
                columnName: string;
            };
        } & {
            id: number;
            name: string;
            active: boolean;
            sourceEntityId: number;
            sourceFieldId: number;
            targetEntityId: number;
            targetFieldId: number;
            relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
        })[];
        targetRelations: ({
            sourceField: {
                id: number;
                label: string;
                columnName: string;
            };
            sourceEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetField: {
                id: number;
                label: string;
                columnName: string;
            };
        } & {
            id: number;
            name: string;
            active: boolean;
            sourceEntityId: number;
            sourceFieldId: number;
            targetEntityId: number;
            targetFieldId: number;
            relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
        })[];
    } & {
        id: number;
        description: string | null;
        label: string;
        updatedAt: Date;
        createdAt: Date;
        source: import(".prisma/client").$Enums.DataDictionarySource;
        active: boolean;
        schemaName: string;
        objectName: string;
        objectType: import(".prisma/client").$Enums.DataDictionaryObjectType;
    }>;
    getEntity(id: number): Promise<{
        fields: {
            id: number;
            description: string | null;
            label: string;
            nullable: boolean;
            updatedAt: Date;
            createdAt: Date;
            visible: boolean;
            entityId: number;
            columnName: string;
            databaseType: string;
            logicalType: import(".prisma/client").$Enums.DataDictionaryLogicalType;
            primaryKey: boolean;
            searchable: boolean;
            filterable: boolean;
            sortable: boolean;
            defaultFormat: string | null;
            displayOrder: number;
        }[];
        sourceRelations: ({
            sourceField: {
                id: number;
                label: string;
                columnName: string;
            };
            sourceEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetField: {
                id: number;
                label: string;
                columnName: string;
            };
        } & {
            id: number;
            name: string;
            active: boolean;
            sourceEntityId: number;
            sourceFieldId: number;
            targetEntityId: number;
            targetFieldId: number;
            relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
        })[];
        targetRelations: ({
            sourceField: {
                id: number;
                label: string;
                columnName: string;
            };
            sourceEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetField: {
                id: number;
                label: string;
                columnName: string;
            };
        } & {
            id: number;
            name: string;
            active: boolean;
            sourceEntityId: number;
            sourceFieldId: number;
            targetEntityId: number;
            targetFieldId: number;
            relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
        })[];
    } & {
        id: number;
        description: string | null;
        label: string;
        updatedAt: Date;
        createdAt: Date;
        source: import(".prisma/client").$Enums.DataDictionarySource;
        active: boolean;
        schemaName: string;
        objectName: string;
        objectType: import(".prisma/client").$Enums.DataDictionaryObjectType;
    }>;
    updateEntity(id: number, dto: UpdateDataDictionaryEntityDto): Promise<{
        fields: {
            id: number;
            description: string | null;
            label: string;
            nullable: boolean;
            updatedAt: Date;
            createdAt: Date;
            visible: boolean;
            entityId: number;
            columnName: string;
            databaseType: string;
            logicalType: import(".prisma/client").$Enums.DataDictionaryLogicalType;
            primaryKey: boolean;
            searchable: boolean;
            filterable: boolean;
            sortable: boolean;
            defaultFormat: string | null;
            displayOrder: number;
        }[];
        sourceRelations: ({
            sourceField: {
                id: number;
                label: string;
                columnName: string;
            };
            sourceEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetField: {
                id: number;
                label: string;
                columnName: string;
            };
        } & {
            id: number;
            name: string;
            active: boolean;
            sourceEntityId: number;
            sourceFieldId: number;
            targetEntityId: number;
            targetFieldId: number;
            relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
        })[];
        targetRelations: ({
            sourceField: {
                id: number;
                label: string;
                columnName: string;
            };
            sourceEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetField: {
                id: number;
                label: string;
                columnName: string;
            };
        } & {
            id: number;
            name: string;
            active: boolean;
            sourceEntityId: number;
            sourceFieldId: number;
            targetEntityId: number;
            targetFieldId: number;
            relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
        })[];
    } & {
        id: number;
        description: string | null;
        label: string;
        updatedAt: Date;
        createdAt: Date;
        source: import(".prisma/client").$Enums.DataDictionarySource;
        active: boolean;
        schemaName: string;
        objectName: string;
        objectType: import(".prisma/client").$Enums.DataDictionaryObjectType;
    }>;
    updateField(id: number, dto: UpdateDataDictionaryFieldDto): Promise<{
        fields: {
            id: number;
            description: string | null;
            label: string;
            nullable: boolean;
            updatedAt: Date;
            createdAt: Date;
            visible: boolean;
            entityId: number;
            columnName: string;
            databaseType: string;
            logicalType: import(".prisma/client").$Enums.DataDictionaryLogicalType;
            primaryKey: boolean;
            searchable: boolean;
            filterable: boolean;
            sortable: boolean;
            defaultFormat: string | null;
            displayOrder: number;
        }[];
        sourceRelations: ({
            sourceField: {
                id: number;
                label: string;
                columnName: string;
            };
            sourceEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetField: {
                id: number;
                label: string;
                columnName: string;
            };
        } & {
            id: number;
            name: string;
            active: boolean;
            sourceEntityId: number;
            sourceFieldId: number;
            targetEntityId: number;
            targetFieldId: number;
            relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
        })[];
        targetRelations: ({
            sourceField: {
                id: number;
                label: string;
                columnName: string;
            };
            sourceEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetEntity: {
                id: number;
                label: string;
                source: import(".prisma/client").$Enums.DataDictionarySource;
            };
            targetField: {
                id: number;
                label: string;
                columnName: string;
            };
        } & {
            id: number;
            name: string;
            active: boolean;
            sourceEntityId: number;
            sourceFieldId: number;
            targetEntityId: number;
            targetFieldId: number;
            relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
        })[];
    } & {
        id: number;
        description: string | null;
        label: string;
        updatedAt: Date;
        createdAt: Date;
        source: import(".prisma/client").$Enums.DataDictionarySource;
        active: boolean;
        schemaName: string;
        objectName: string;
        objectType: import(".prisma/client").$Enums.DataDictionaryObjectType;
    }>;
    listRelations(query: ListDataDictionaryRelationsDto): import(".prisma/client").Prisma.PrismaPromise<({
        sourceField: {
            id: number;
            label: string;
            columnName: string;
        };
        sourceEntity: {
            id: number;
            label: string;
            source: import(".prisma/client").$Enums.DataDictionarySource;
        };
        targetEntity: {
            id: number;
            label: string;
            source: import(".prisma/client").$Enums.DataDictionarySource;
        };
        targetField: {
            id: number;
            label: string;
            columnName: string;
        };
    } & {
        id: number;
        name: string;
        active: boolean;
        sourceEntityId: number;
        sourceFieldId: number;
        targetEntityId: number;
        targetFieldId: number;
        relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
    })[]>;
    createRelation(dto: CreateDataDictionaryRelationDto): Promise<{
        sourceField: {
            id: number;
            label: string;
            columnName: string;
        };
        sourceEntity: {
            id: number;
            label: string;
            source: import(".prisma/client").$Enums.DataDictionarySource;
        };
        targetEntity: {
            id: number;
            label: string;
            source: import(".prisma/client").$Enums.DataDictionarySource;
        };
        targetField: {
            id: number;
            label: string;
            columnName: string;
        };
    } & {
        id: number;
        name: string;
        active: boolean;
        sourceEntityId: number;
        sourceFieldId: number;
        targetEntityId: number;
        targetFieldId: number;
        relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
    }>;
    updateRelation(id: number, dto: UpdateDataDictionaryRelationDto): Promise<{
        sourceField: {
            id: number;
            label: string;
            columnName: string;
        };
        sourceEntity: {
            id: number;
            label: string;
            source: import(".prisma/client").$Enums.DataDictionarySource;
        };
        targetEntity: {
            id: number;
            label: string;
            source: import(".prisma/client").$Enums.DataDictionarySource;
        };
        targetField: {
            id: number;
            label: string;
            columnName: string;
        };
    } & {
        id: number;
        name: string;
        active: boolean;
        sourceEntityId: number;
        sourceFieldId: number;
        targetEntityId: number;
        targetFieldId: number;
        relationType: import(".prisma/client").$Enums.DataDictionaryRelationType;
    }>;
}
