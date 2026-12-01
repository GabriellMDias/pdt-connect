import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

export class DailyResultEditValueChangeDto {
  @ApiProperty({ type: 'integer', minimum: 0, example: 3 })
  @IsInt()
  @Min(0)
  @Type(() => Number)
  costCenterId: number;

  @ApiPropertyOptional({ example: 'recBruta', nullable: true, description: 'Informe a linha configurada ou o campo direto.' })
  @IsOptional()
  @IsString()
  lineId?: string;

  @ApiPropertyOptional({ example: 'recBruta', nullable: true, description: 'Campo direto editável. Quando reconhecido com lineId, deve corresponder à origem da linha.' })
  @IsOptional()
  @IsString()
  field?: string;

  @ApiProperty({ example: 12500.45 })
  @IsNumber()
  @Type(() => Number)
  value: number;
}

export class UpdateDailyResultEditValuesDto {
  @ApiProperty({ example: '2026-05', pattern: '^\\d{4}-\\d{2}(-\\d{2})?$' })
  @Matches(/^\d{4}-\d{2}(-\d{2})?$/)
  month: string;

  @ApiProperty({ type: 'integer', minimum: 0, example: 1 })
  @IsInt()
  @Min(0)
  @Type(() => Number)
  storeId: number;

  @ApiProperty({ type: [DailyResultEditValueChangeDto], minItems: 1 })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => DailyResultEditValueChangeDto)
  changes: DailyResultEditValueChangeDto[];
}
