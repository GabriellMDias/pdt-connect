import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
  Matches,
  Min,
} from 'class-validator';

export class DailyResultConsolidationDryRunDto {
  @ApiProperty({ example: '2026-03', pattern: '^\\d{4}-\\d{2}(-\\d{2})?$' })
  @Matches(/^\d{4}-\d{2}(-\d{2})?$/)
  month: string;

  @ApiProperty({ type: 'integer', minimum: 0, example: 1 })
  @IsInt()
  @Min(0)
  @Type(() => Number)
  storeId: number;

  @ApiPropertyOptional({
    type: String,
    description: 'Aceita lista ou texto separado por vírgulas. A confirmação recalcula todas as linhas diretas.',
    example: ['recBruta'],
    oneOf: [{ type: 'array', minItems: 1, items: { type: 'string' } }, { type: 'string' }],
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (Array.isArray(value)) return value.map((item) => String(item));
    return String(value)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  })
  lineIds?: string[];
}
