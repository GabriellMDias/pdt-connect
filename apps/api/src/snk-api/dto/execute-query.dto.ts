import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ExecuteQueryDto {
  @ApiProperty({ minLength: 5, example: 'SELECT 1 AS SYNTHETIC_VALUE',
    description: 'Texto encaminhado ao provedor. A validação atual exige string com pelo menos cinco caracteres.' })
  @IsString()
  @MinLength(5)
  sql!: string;
}
