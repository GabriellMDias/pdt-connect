import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  DataDictionaryLogicalType,
  DataDictionaryObjectType,
  DataDictionaryRelationType,
  DataDictionarySource,
} from "@prisma/client";

export class DictionaryErrorResponse {
  @ApiProperty() statusCode: number;
  @ApiProperty({
    oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
  })
  message: string | string[];
  @ApiPropertyOptional() error?: string;
}

type DictionarySchemaMetadata = { label?: string; description?: string };
const schemaMetadataProperty = {
  type: "object" as const,
  nullable: true,
  properties: {
    label: { type: "string" as const },
    description: { type: "string" as const },
  },
};

export class DictionaryFieldCount {
  @ApiProperty() fields: number;
}

export class DictionaryEntitySummaryResponse {
  @ApiProperty() id: number;
  @ApiProperty({ enum: DataDictionarySource }) source: DataDictionarySource;
  @ApiProperty() schemaName: string;
  @ApiProperty() objectName: string;
  @ApiProperty({ enum: DataDictionaryObjectType })
  objectType: DataDictionaryObjectType;
  @ApiProperty() label: string;
  @ApiProperty({ nullable: true, type: String }) description: string | null;
  @ApiProperty() active: boolean;
  @ApiProperty() isPresent: boolean;
  @ApiProperty({ nullable: true, type: String }) prismaModel: string | null;
  @ApiProperty(schemaMetadataProperty)
  schemaMetadata: DictionarySchemaMetadata | null;
  @ApiProperty({ format: "date-time", type: String }) createdAt: string;
  @ApiProperty({ format: "date-time", type: String }) updatedAt: string;
  @ApiPropertyOptional({ type: DictionaryFieldCount })
  _count?: DictionaryFieldCount;
}

export class DictionaryFieldResponse {
  @ApiProperty() id: number;
  @ApiProperty() entityId: number;
  @ApiProperty() columnName: string;
  @ApiProperty() label: string;
  @ApiProperty({ nullable: true, type: String }) description: string | null;
  @ApiProperty() databaseType: string;
  @ApiProperty({ enum: DataDictionaryLogicalType })
  logicalType: DataDictionaryLogicalType;
  @ApiProperty() nullable: boolean;
  @ApiProperty() primaryKey: boolean;
  @ApiProperty() isPresent: boolean;
  @ApiProperty() sensitive: boolean;
  @ApiProperty({ nullable: true, type: String }) prismaField: string | null;
  @ApiProperty(schemaMetadataProperty)
  schemaMetadata: DictionarySchemaMetadata | null;
  @ApiProperty() visible: boolean;
  @ApiProperty() searchable: boolean;
  @ApiProperty() filterable: boolean;
  @ApiProperty() sortable: boolean;
  @ApiProperty({ nullable: true, type: String }) defaultFormat: string | null;
  @ApiProperty() displayOrder: number;
  @ApiProperty({ format: "date-time", type: String }) createdAt: string;
  @ApiProperty({ format: "date-time", type: String }) updatedAt: string;
}

export class DictionaryEntityReference {
  @ApiProperty() id: number;
  @ApiProperty() label: string;
  @ApiProperty({ enum: DataDictionarySource }) source: DataDictionarySource;
}

export class DictionaryFieldReference {
  @ApiProperty() id: number;
  @ApiProperty() columnName: string;
  @ApiProperty() label: string;
}

export class DictionaryFieldPair {
  @ApiProperty() sourceColumnName: string;
  @ApiProperty() targetColumnName: string;
}

export class DictionaryRelationResponse {
  @ApiProperty() id: number;
  @ApiProperty() name: string;
  @ApiProperty() sourceEntityId: number;
  @ApiProperty() sourceFieldId: number;
  @ApiProperty() targetEntityId: number;
  @ApiProperty() targetFieldId: number;
  @ApiProperty({ enum: DataDictionaryRelationType })
  relationType: DataDictionaryRelationType;
  @ApiProperty() active: boolean;
  @ApiProperty() isPresent: boolean;
  @ApiProperty({
    description:
      "Origem da relação; valores conhecidos: MANUAL, POSTGRES, PRISMA.",
  })
  origin: string;
  @ApiProperty({ nullable: true, type: String }) physicalKey: string | null;
  @ApiProperty({ nullable: true, type: [DictionaryFieldPair] }) fieldPairs:
    | DictionaryFieldPair[]
    | null;
  @ApiProperty({ type: DictionaryEntityReference })
  sourceEntity: DictionaryEntityReference;
  @ApiProperty({ type: DictionaryFieldReference })
  sourceField: DictionaryFieldReference;
  @ApiProperty({ type: DictionaryEntityReference })
  targetEntity: DictionaryEntityReference;
  @ApiProperty({ type: DictionaryFieldReference })
  targetField: DictionaryFieldReference;
}

export class DictionaryEntityDetailResponse extends DictionaryEntitySummaryResponse {
  @ApiProperty({ type: [DictionaryFieldResponse] })
  fields: DictionaryFieldResponse[];
  @ApiProperty({ type: [DictionaryRelationResponse] })
  sourceRelations: DictionaryRelationResponse[];
  @ApiProperty({ type: [DictionaryRelationResponse] })
  targetRelations: DictionaryRelationResponse[];
}

export class DictionarySyncResultResponse {
  @ApiProperty() entities: number;
  @ApiProperty() fields: number;
  @ApiProperty() relations: number;
  @ApiProperty() unavailableModels: number;
}

export class DictionarySyncStatusResponse {
  @ApiProperty({ enum: ["idle", "running", "success", "error"] }) state: string;
  @ApiProperty({ nullable: true, format: "date-time", type: String })
  lastStartedAt: string | null;
  @ApiProperty({ nullable: true, format: "date-time", type: String })
  lastFinishedAt: string | null;
  @ApiPropertyOptional({ type: DictionarySyncResultResponse })
  result?: DictionarySyncResultResponse;
  @ApiPropertyOptional() error?: string;
}

export class DictionaryObjectResponse {
  @ApiProperty() schemaName: string;
  @ApiProperty() objectName: string;
  @ApiProperty({ enum: DataDictionaryObjectType })
  objectType: DataDictionaryObjectType;
}

export class DictionaryPreviewFieldResponse {
  @ApiProperty() columnName: string;
  @ApiProperty() databaseType: string;
  @ApiProperty({ enum: DataDictionaryLogicalType })
  logicalType: DataDictionaryLogicalType;
  @ApiProperty() nullable: boolean;
  @ApiProperty() primaryKey: boolean;
  @ApiProperty() displayOrder: number;
  @ApiProperty() suggestedLabel: string;
}

export class DictionaryPreviewRelationResponse {
  @ApiProperty() name: string;
  @ApiProperty() sourceSchemaName: string;
  @ApiProperty() sourceObjectName: string;
  @ApiProperty() targetSchemaName: string;
  @ApiProperty() targetObjectName: string;
  @ApiProperty({ type: [DictionaryFieldPair] })
  fieldPairs: DictionaryFieldPair[];
  @ApiProperty({ enum: DataDictionaryRelationType })
  relationType: DataDictionaryRelationType;
}

export class DictionaryPreviewResponse extends DictionaryObjectResponse {
  @ApiProperty({ enum: DataDictionarySource }) source: DataDictionarySource;
  @ApiProperty() suggestedLabel: string;
  @ApiProperty({ type: [DictionaryPreviewFieldResponse] })
  fields: DictionaryPreviewFieldResponse[];
  @ApiPropertyOptional({ type: [DictionaryPreviewRelationResponse] })
  relations?: DictionaryPreviewRelationResponse[];
}
