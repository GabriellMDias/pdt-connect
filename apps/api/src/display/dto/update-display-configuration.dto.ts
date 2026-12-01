import { DisplayTheme } from "@prisma/client";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { BRAZIL_STATE_CODES } from "../display.constants";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

const trimNullable = ({ value }: { value: unknown }) => {
  if (typeof value !== "string") return value;
  const normalized = value.trim();
  return normalized || null;
};

export class UpdateDisplayConfigurationDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @ApiProperty({ example: "TV Padaria", minLength: 1, maxLength: 120 })
  name: string;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @ApiPropertyOptional({ type: "integer", example: 1, nullable: true, minimum: 1 })
  storeId?: number | null;

  @Transform(({ value }) =>
    typeof value === "string" ? value.trim().toUpperCase() : value,
  )
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  @IsIn(BRAZIL_STATE_CODES)
  @ApiPropertyOptional({ type: String, example: "SP", nullable: true })
  locationState?: string | null;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1_000_000)
  @Max(9_999_999)
  @ApiPropertyOptional({ type: "integer", example: 3550308, nullable: true, minimum: 1_000_000, maximum: 9_999_999 })
  locationCityCode?: number | null;

  @Transform(trimNullable)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @ApiPropertyOptional({ type: String, example: "São Paulo", nullable: true, maxLength: 120 })
  locationCityName?: string | null;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @ApiProperty({ type: "integer", example: 15, minimum: 1 })
  listTransitionSeconds: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @ApiProperty({ type: "integer", example: 10, minimum: 1 })
  promoTransitionSeconds: number;

  @IsEnum(DisplayTheme)
  @ApiProperty({ enum: DisplayTheme, example: DisplayTheme.DEFAULT })
  theme: DisplayTheme;

  @Transform(trimNullable)
  @IsOptional()
  @IsString()
  @MaxLength(280)
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 280 })
  footerText?: string | null;

  @IsBoolean()
  @ApiProperty({ example: false })
  verticalLayout: boolean;

  @IsBoolean()
  @ApiProperty({ example: true })
  showLogo: boolean;

  @IsBoolean()
  @ApiProperty({ example: false })
  promotionalOnly: boolean;

  @IsBoolean()
  @ApiProperty({ example: false })
  showNews: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @ApiProperty({ type: "integer", example: 1, minimum: 1 })
  expectedConfigurationRevision: number;
}
