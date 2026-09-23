import { DataDictionarySource } from "@prisma/client";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

export class CreateReportDto {
  @IsString() @Matches(/^[a-z][a-z0-9-]{2,79}$/) key!: string;
  @IsString() @IsNotEmpty() @MaxLength(160) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsEnum(DataDictionarySource) dataSource!: DataDictionarySource;
  @IsOptional() @IsBoolean() controlAccess?: boolean;
}

export class UpdateReportDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(160) name?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsBoolean() controlAccess?: boolean;
}

export class SaveDraftDto {
  @IsOptional() @IsUUID() versionId?: string;
  @IsInt() @Min(1) revision!: number;
  @IsString() sqlText!: string;
  @IsObject() pageConfig!: Record<string, unknown>;
  @IsObject() layout!: Record<string, unknown>;
  @IsArray() parameters!: unknown[];
  @IsArray() fields!: unknown[];
  @IsArray() variables!: unknown[];
  @IsArray() groups!: unknown[];
}

export class PublishReportDto {
  @IsOptional() @IsUUID() versionId?: string;
  @IsOptional() @IsInt() @Min(1) revision?: number;
}

export class QueryParameterDto {
  @IsString() @Matches(/^[A-Za-z_][A-Za-z0-9_]*$/) name!: string;
  @IsString() type!: string;
  @IsOptional() required?: boolean;
  @IsOptional() defaultValue?: unknown;
  @IsOptional() sampleValue?: unknown;
}

export class ReportQueryDto {
  @IsString() sqlText!: string;
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QueryParameterDto)
  parameters!: QueryParameterDto[];
  @IsOptional() @IsInt() @Min(0) @Max(50_000) limit?: number;
}

export class ExecuteReportDto {
  @IsOptional() @IsObject() parameters?: Record<string, unknown>;
}
