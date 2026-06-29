import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ArquivoAnaliseQueryDto {
  @IsOptional()
  @IsString()
  storeIds?: string; // "1,2,3"

  @ApiProperty({
    example: '2025-07-29T00:00:00.000Z',
    description: 'Data inicial em ISO 8601.',
  })
  @IsDateString(
    {},
    { message: 'initialDate deve ser uma data valida em formato ISO 8601.' },
  )
  initialDate!: string;

  @ApiProperty({
    example: '2025-07-31T23:59:59.999Z',
    description: 'Data final em ISO 8601.',
  })
  @IsDateString(
    {},
    { message: 'finalDate deve ser uma data valida em formato ISO 8601.' },
  )
  finalDate!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;
}
