import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

function parseNumberArray(value: unknown) {
  if (value === undefined || value === null || value === '') return undefined;

  const rawValues = Array.isArray(value) ? value : [value];
  return rawValues
    .flatMap((item) => String(item).split(','))
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => Number(item));
}

export class ListConsumptionsQueryDto {
  @ApiProperty({
    example: '2026-01-01',
    description: 'Data inicial (YYYY-MM-DD).',
  })
  @IsDateString()
  initialDate!: string;

  @ApiProperty({
    example: '2026-01-31',
    description: 'Data final (YYYY-MM-DD).',
  })
  @IsDateString()
  finalDate!: string;

  @ApiPropertyOptional({
    type: Number,
    isArray: true,
    example: [1, 5],
    description: 'Lojas filtradas. Aceita repeticao ou string separada por virgula.',
  })
  @IsOptional()
  @IsArray()
  @Transform(({ value }) => parseNumberArray(value))
  @IsInt({ each: true })
  @Min(1, { each: true })
  storeIds?: number[];

  @ApiPropertyOptional({ example: 27 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  consumptionTypeId?: number;

  @ApiPropertyOptional({ example: 12345 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  productId?: number;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ example: 50, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize: number = 50;
}
