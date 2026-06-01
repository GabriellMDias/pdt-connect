import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsArray, IsDateString, IsInt, IsOptional, Min } from "class-validator";

function parseNumberArray(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined;

  const rawValues = Array.isArray(value) ? value : [value];
  return rawValues
    .flatMap((item) => String(item).split(","))
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => Number(item));
}

export class VendaDiariaCentroCustoQueryDto {
  @ApiProperty({
    example: "2026-01-01",
    description: "Data inicial (YYYY-MM-DD)",
  })
  @IsDateString()
  initialDate!: string;

  @ApiProperty({
    example: "2026-01-31",
    description: "Data final (YYYY-MM-DD)",
  })
  @IsDateString()
  finalDate!: string;

  @ApiPropertyOptional({
    type: [Number],
    example: [1, 5],
    description: "IDs de loja",
  })
  @IsOptional()
  @IsArray()
  @Transform(({ value, obj }) => parseNumberArray(value ?? obj.storeId))
  @IsInt({ each: true })
  @Min(1, { each: true })
  storeIds?: number[];

  @ApiPropertyOptional({
    type: [Number],
    example: [3, 8],
    description: "IDs de centro de custo. Use 0 para SEM CENTRO CUSTO.",
  })
  @IsOptional()
  @IsArray()
  @Transform(({ value, obj }) => parseNumberArray(value ?? obj.costCenterId))
  @IsInt({ each: true })
  @Min(0, { each: true })
  costCenterIds?: number[];
}
