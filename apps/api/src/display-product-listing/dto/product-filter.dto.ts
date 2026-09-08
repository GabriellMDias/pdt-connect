import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from "class-validator";

function trimOptional(value: unknown) {
  return typeof value === "string" ? value.trim() || undefined : value;
}

function parseStringArray(value: unknown): string[] | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const values = (Array.isArray(value) ? value : [value])
    .flatMap((item) => String(item).split(","))
    .map((item) => item.trim())
    .filter(Boolean);
  return values.length > 0 ? [...new Set(values)] : undefined;
}

export class ProductFilterDto {
  @ApiProperty({ description: "ID da loja no PDT Connect/VRMaster" })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  storeId!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  productId?: number;

  @ApiPropertyOptional({
    description: "Código de barras tratado como texto, preservando zeros",
  })
  @IsOptional()
  @Transform(({ value }) => trimOptional(value))
  @IsString()
  @Matches(/^\d+$/)
  @MaxLength(64)
  barcode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => trimOptional(value))
  @IsString()
  @MaxLength(160)
  description?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ["1.2", "3.4.5"],
    description: "Um ou mais caminhos hierárquicos, do mercadológico 1 ao 5",
  })
  @IsOptional()
  @Transform(({ value }) => parseStringArray(value))
  @IsArray()
  @ArrayMaxSize(50)
  @Matches(/^\d+(?:\.\d+){0,4}$/, { each: true })
  merchandisingPaths?: string[];
}
