import { DataDictionaryLogicalType, DataDictionaryRelationType, DataDictionarySource } from '@prisma/client';
export declare class SourceQueryDto {
    source: DataDictionarySource;
}
export declare class ObjectsQueryDto extends SourceQueryDto {
    schemaName: string;
}
export declare class IntrospectionPreviewDto extends ObjectsQueryDto {
    objectName: string;
}
export declare class ImportFieldOverrideDto {
    columnName: string;
    label?: string;
    description?: string | null;
    logicalType?: DataDictionaryLogicalType;
    visible?: boolean;
    searchable?: boolean;
    filterable?: boolean;
    sortable?: boolean;
    defaultFormat?: string | null;
    displayOrder?: number;
}
export declare class ImportDataDictionaryEntityDto extends IntrospectionPreviewDto {
    label: string;
    description?: string | null;
    active?: boolean;
    fields?: ImportFieldOverrideDto[];
}
export declare class ListDataDictionaryEntitiesDto {
    source?: DataDictionarySource;
    search?: string;
    active?: boolean;
}
export declare class UpdateDataDictionaryEntityDto {
    label?: string;
    description?: string | null;
    active?: boolean;
}
export declare class UpdateDataDictionaryFieldDto {
    label?: string;
    description?: string | null;
    logicalType?: DataDictionaryLogicalType;
    visible?: boolean;
    searchable?: boolean;
    filterable?: boolean;
    sortable?: boolean;
    defaultFormat?: string | null;
    displayOrder?: number;
}
export declare class ListDataDictionaryRelationsDto {
    entityId?: number;
}
export declare class CreateDataDictionaryRelationDto {
    name: string;
    sourceEntityId: number;
    sourceFieldId: number;
    targetEntityId: number;
    targetFieldId: number;
    relationType: DataDictionaryRelationType;
    active?: boolean;
}
export declare class UpdateDataDictionaryRelationDto {
    name?: string;
    sourceEntityId?: number;
    sourceFieldId?: number;
    targetEntityId?: number;
    targetFieldId?: number;
    relationType?: DataDictionaryRelationType;
    active?: boolean;
}
