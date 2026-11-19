import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsDateString, IsNumber, IsOptional } from 'class-validator';

function parseNumberArray(value: unknown) {
  if (value === undefined || value === null || value === '') return undefined;
  if (Array.isArray(value)) return value.map((item) => Number(item));
  return String(value)
    .split(',')
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isFinite(item));
}

export class GetRecBrutaDetailsQueryDto {
  @ApiProperty({ example: '2026-03-01', description: 'Data ISO inicial, inclusive. A consulta usa somente o dia informado.' })
  @IsDateString()
  initialDate: string;

  @ApiProperty({ example: '2026-03-31', description: 'Data ISO final, inclusive. A consulta usa somente o dia informado.' })
  @IsDateString()
  finalDate: string;

  @ApiPropertyOptional({ type: [Number], example: [1, 5], description: 'IDs de loja em lista ou separados por vírgulas. Informe ao menos um ID positivo em storeIds ou storeId.' })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsNumber({}, { each: true })
  @Transform(({ value }) => parseNumberArray(value))
  storeIds?: number[];

  @ApiPropertyOptional({ type: [Number], example: [1, 5], description: 'Nome legado, combinado com storeIds.' })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsNumber({}, { each: true })
  @Transform(({ value }) => parseNumberArray(value))
  storeId?: number[];

  @ApiPropertyOptional({ type: [Number], example: [3, 8, 9], description: 'IDs de centros de custo em lista ou separados por vírgulas.' })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsNumber({}, { each: true })
  @Transform(({ value }) => parseNumberArray(value))
  costCenterIds?: number[];

  @ApiPropertyOptional({ type: [Number], example: [3, 8, 9], description: 'Nome legado, combinado com costCenterIds.' })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsNumber({}, { each: true })
  @Transform(({ value }) => parseNumberArray(value))
  costCenterId?: number[];
}
