import { PartialType } from "@nestjs/swagger";
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { REPORT_LAUNCHER_ICON_KEYS } from "src/report-builder/report-launcher.constants";

export class CreateLauncherMenuSectionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  label!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  parentMenuKey?: string | null;

  @IsIn(REPORT_LAUNCHER_ICON_KEYS)
  iconKey!: (typeof REPORT_LAUNCHER_ICON_KEYS)[number];

  @IsInt()
  @Min(-10_000)
  @Max(10_000)
  sortOrder!: number;
}

export class UpdateLauncherMenuSectionDto extends PartialType(
  CreateLauncherMenuSectionDto,
) {}
