import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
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
import { DashboardComponentType, DataDictionarySource } from "@prisma/client";
import { PartialType } from "@nestjs/swagger";
import {
  REPORT_LAUNCHER_ICON_KEYS,
  REPORT_LAUNCHER_MENU_KEYS,
} from "src/report-builder/report-launcher.constants";
import type {
  ReportParameterDefinition,
  ReportFieldDefinition,
} from "src/report-builder/report-layout.types";
import type { DashboardTableConfig } from "./dashboard-table.config";
import type { DashboardTextConfig } from "./dashboard-text.config";
import type { DashboardComponentEvent } from "./dashboard-component-events";
import {
  DASHBOARD_LEVEL_ARGUMENT_TYPES,
  type DashboardLevelArgumentType,
} from "./dashboard-level-arguments";

export class CreateDashboardDto {
  @Matches(/^[a-z][a-z0-9-]{2,79}$/) key!: string;
  @IsString() @IsNotEmpty() @MaxLength(160) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsEnum(DataDictionarySource) dataSource!: DataDictionarySource;
  @IsOptional() @IsBoolean() controlAccess?: boolean;
}
export class UpdateDashboardDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(160) name?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsBoolean() controlAccess?: boolean;
}
export class DashboardComponentDto {
  @Matches(/^[A-Za-z0-9_-]{1,80}$/) key!: string;
  @IsString() @MaxLength(160) title!: string;
  @IsEnum(DashboardComponentType) type!: DashboardComponentType;
  @IsInt() @Min(0) @Max(1000) sortOrder!: number;
  @IsInt() @Min(0) @Max(11) x!: number;
  @IsInt() @Min(0) @Max(10000) y!: number;
  @IsInt() @Min(1) @Max(12) width!: number;
  @IsInt() @Min(80) @Max(4000) height!: number;
  @IsString() @MaxLength(30000) sqlText!: string;
  @IsString() @MaxLength(20000) text!: string;
  @IsArray()
  @ArrayMaxSize(100)
  @IsObject({ each: true })
  fields!: ReportFieldDefinition[];
  @IsOptional()
  @IsEnum(DataDictionarySource)
  dataSource?: DataDictionarySource | null;
  @IsOptional() @IsObject() tableConfig?: Partial<DashboardTableConfig>;
  @IsOptional() @IsObject() textConfig?: Partial<DashboardTextConfig>;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1)
  @IsObject({ each: true })
  events?: DashboardComponentEvent[] | null;
}
export class DashboardLevelArgumentDto {
  @Matches(/^[A-Za-z_][A-Za-z0-9_]{0,79}$/) name!: string;
  @IsIn(DASHBOARD_LEVEL_ARGUMENT_TYPES) type!: DashboardLevelArgumentType;
  @IsBoolean() required!: boolean;
}
export class DashboardLevelDto {
  @Matches(/^[A-Za-z0-9_-]{1,80}$/) key!: string;
  @IsString() @IsNotEmpty() @MaxLength(160) name!: string;
  @IsInt() @Min(0) @Max(1000) sortOrder!: number;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => DashboardLevelArgumentDto)
  arguments?: DashboardLevelArgumentDto[];
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DashboardComponentDto)
  components!: DashboardComponentDto[];
}
export class SaveDashboardDto {
  @IsInt() @Min(1) revision!: number;
  @IsArray()
  @ArrayMaxSize(30)
  @IsObject({ each: true })
  parameters!: ReportParameterDefinition[];
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => DashboardLevelDto)
  levels!: DashboardLevelDto[];
}
export class PublishDashboardDto {
  @IsInt() @Min(1) revision!: number;
}
export class DashboardQueryDto {
  @IsString() @MaxLength(30000) sqlText!: string;
  @IsOptional()
  @IsEnum(DataDictionarySource)
  dataSource?: DataDictionarySource | null;
  @IsOptional() @IsObject() parameters?: Record<string, unknown>;
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{1,80}$/) levelKey?: string;
}
export class DashboardBlockSortDto {
  @IsString() @MaxLength(200) field!: string;
  @IsIn(["asc", "desc"]) direction!: "asc" | "desc";
}
export class DashboardBlockFilterDto {
  @IsString() @MaxLength(200) field!: string;
  @IsIn(["eq", "contains", "gte", "lte", "isNull", "in", "notIn"])
  operator!: "eq" | "contains" | "gte" | "lte" | "isNull" | "in" | "notIn";
  @IsOptional() value?: unknown;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) values?: unknown[];
}
export class DashboardBlocksDto {
  @IsOptional() @IsObject() parameters?: Record<string, unknown>;
  @IsInt() @Min(0) @Max(10000000) offset!: number;
  @IsInt() @Min(1) @Max(500) limit!: number;
  @IsOptional() @IsUUID() expectedVersionId?: string;
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardBlockSortDto)
  sort?: DashboardBlockSortDto;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DashboardBlockFilterDto)
  filters?: DashboardBlockFilterDto[];
}
export class ExecuteDashboardDto {
  @IsOptional() @IsObject() parameters?: Record<string, unknown>;
  @IsOptional() @IsUUID() expectedVersionId?: string;
}
export class DashboardDistinctDto extends ExecuteDashboardDto {
  @IsString() @MaxLength(200) field!: string;
  @IsOptional() @IsString() @MaxLength(200) search?: string;
  @IsInt() @Min(0) @Max(10000000) offset!: number;
  @IsInt() @Min(1) @Max(100) limit!: number;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DashboardBlockFilterDto)
  filters?: DashboardBlockFilterDto[];
}
export class DashboardExportColumnDto {
  @IsString() @MaxLength(200) field!: string;
  @IsOptional() @IsInt() @Min(40) @Max(10000) width?: number;
}
export class DashboardExportDto extends ExecuteDashboardDto {
  @IsIn(["XLSX", "PDF"]) format!: "XLSX" | "PDF";
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardBlockSortDto)
  sort?: DashboardBlockSortDto;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DashboardBlockFilterDto)
  filters?: DashboardBlockFilterDto[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => DashboardExportColumnDto)
  columns?: DashboardExportColumnDto[];
}
export class DashboardLauncherDto {
  @IsString() @IsNotEmpty() @MaxLength(160) label!: string;
  @IsIn(REPORT_LAUNCHER_MENU_KEYS) parentMenuKey!: string;
  @IsIn(REPORT_LAUNCHER_ICON_KEYS) iconKey!: string;
  @IsInt() @Min(-1000) @Max(1000) sortOrder!: number;
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsObject() parameterPreset?: Record<string, unknown>;
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  keywords!: string[];
}
export class UpdateDashboardLauncherDto extends PartialType(
  DashboardLauncherDto,
) {}
