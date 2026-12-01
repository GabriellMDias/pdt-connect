import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';

export class ReverseMonthlyResultConsolidationDto {
  @ApiProperty({ example: '2026-03', pattern: '^\\d{4}-\\d{2}(-\\d{2})?$' })
  @Matches(/^\d{4}-\d{2}(-\d{2})?$/)
  month: string;

  @ApiProperty({ type: 'integer', minimum: 0, example: 1 })
  @IsInt()
  @Min(0)
  @Type(() => Number)
  storeId: number;

  @ApiPropertyOptional({ nullable: true, example: 'Estorno solicitado pela conferência mensal' })
  @IsOptional()
  @IsString()
  notes?: string;
}
