import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const ToBoolean = () =>
  Transform(({ value }) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value === 1;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (['true', '1', 'on', 'yes'].includes(normalized)) return true;
      if (['false', '0', 'off', 'no'].includes(normalized)) return false;
    }

    return value;
  });

export class CreateSpedAnalysisGroupDto {
  @ApiProperty({
    description: 'Codigo unico/slug do grupo de analises SPED.',
    example: 'c170',
  })
  @IsString()
  @MaxLength(80)
  @Matches(/^[a-z0-9][a-z0-9_-]*$/i, {
    message:
      'code deve conter apenas letras, numeros, underline ou hifen, sem espacos.',
  })
  code!: string;

  @ApiProperty({
    description: 'Nome exibido do grupo.',
    example: 'C170',
  })
  @IsString()
  @MaxLength(160)
  name!: string;

  @ApiPropertyOptional({
    description: 'Descricao administrativa do grupo.',
    example: 'Validacoes item a item do registro C170.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({
    description: 'Estado operacional inicial do grupo.',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  @ToBoolean()
  active?: boolean;

  @ApiPropertyOptional({
    description: 'Ordem de exibicao/execucao relativa do grupo.',
    example: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateSpedAnalysisGroupDto {
  @ApiPropertyOptional({
    description: 'Nome exibido do grupo.',
    example: 'C170',
  })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional({
    description: 'Descricao administrativa do grupo.',
    example: 'Validacoes item a item do registro C170.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({
    description: 'Ordem de exibicao/execucao relativa do grupo.',
    example: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Reorganizacao dos grupos SPED',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class UpdateSpedAnalysisGroupActiveDto {
  @ApiProperty({
    description: 'Ativa ou inativa o grupo.',
    example: false,
  })
  @IsBoolean()
  @ToBoolean()
  active!: boolean;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Grupo pausado para reorganizacao',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
