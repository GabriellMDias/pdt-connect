import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  DataDictionaryLogicalType,
  DataDictionaryRelationType,
  DataDictionarySource,
} from '@prisma/client';

const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_$]*$/;

export class SourceQueryDto {
  @IsEnum(DataDictionarySource)
  source: DataDictionarySource;
}

export class ObjectsQueryDto extends SourceQueryDto {
  @IsString()
  @Matches(IDENTIFIER_PATTERN)
  schemaName: string;
}

export class IntrospectionPreviewDto extends ObjectsQueryDto {
  @IsString()
  @Matches(IDENTIFIER_PATTERN)
  objectName: string;
}

export class ImportFieldOverrideDto {
  @IsString()
  @Matches(IDENTIFIER_PATTERN)
  columnName: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsEnum(DataDictionaryLogicalType)
  logicalType?: DataDictionaryLogicalType;

  @IsOptional()
  @IsBoolean()
  visible?: boolean;

  @IsOptional()
  @IsBoolean()
  searchable?: boolean;

  @IsOptional()
  @IsBoolean()
  filterable?: boolean;

  @IsOptional()
  @IsBoolean()
  sortable?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  defaultFormat?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;
}

export class ImportDataDictionaryEntityDto extends IntrospectionPreviewDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  label: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportFieldOverrideDto)
  fields?: ImportFieldOverrideDto[];
}

export class ListDataDictionaryEntitiesDto {
  @IsOptional()
  @IsEnum(DataDictionarySource)
  source?: DataDictionarySource;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === '') return undefined;
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    return value;
  })
  @IsBoolean()
  active?: boolean;
}

export class UpdateDataDictionaryEntityDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateDataDictionaryFieldDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsEnum(DataDictionaryLogicalType)
  logicalType?: DataDictionaryLogicalType;

  @IsOptional()
  @IsBoolean()
  visible?: boolean;

  @IsOptional()
  @IsBoolean()
  searchable?: boolean;

  @IsOptional()
  @IsBoolean()
  filterable?: boolean;

  @IsOptional()
  @IsBoolean()
  sortable?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  defaultFormat?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;
}

export class ListDataDictionaryRelationsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  entityId?: number;
}

export class CreateDataDictionaryRelationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsInt()
  @Min(1)
  sourceEntityId: number;

  @IsInt()
  @Min(1)
  sourceFieldId: number;

  @IsInt()
  @Min(1)
  targetEntityId: number;

  @IsInt()
  @Min(1)
  targetFieldId: number;

  @IsEnum(DataDictionaryRelationType)
  relationType: DataDictionaryRelationType;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateDataDictionaryRelationDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceEntityId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceFieldId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  targetEntityId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  targetFieldId?: number;

  @IsOptional()
  @IsEnum(DataDictionaryRelationType)
  relationType?: DataDictionaryRelationType;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
