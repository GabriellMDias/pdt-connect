import { PartialType } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import {
  REPORT_LAUNCHER_ICON_KEYS,
  REPORT_LAUNCHER_MENU_KEYS,
} from "../report-launcher.constants";

export class CreateReportLauncherDto {
  @IsString()
  @MaxLength(160)
  label!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsIn(REPORT_LAUNCHER_MENU_KEYS)
  parentMenuKey!: (typeof REPORT_LAUNCHER_MENU_KEYS)[number];

  @IsOptional()
  @IsIn(REPORT_LAUNCHER_ICON_KEYS)
  iconKey?: (typeof REPORT_LAUNCHER_ICON_KEYS)[number] | null;

  @IsOptional()
  @IsInt()
  @Min(-10_000)
  @Max(10_000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsObject()
  parameterPreset?: Record<string, unknown> | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  keywords?: string[];
}

export class UpdateReportLauncherDto extends PartialType(
  CreateReportLauncherDto,
) {}
