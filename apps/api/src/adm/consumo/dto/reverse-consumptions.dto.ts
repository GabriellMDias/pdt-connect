import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsInt, Min } from 'class-validator';

export class ReverseConsumptionsDto {
  @ApiProperty({
    type: [Number],
    example: [123, 124],
    description: 'IDs dos lancamentos de consumo selecionados.',
  })
  @IsArray()
  @ArrayNotEmpty()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  consumptionIds!: number[];
}
