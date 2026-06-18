import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { SpedRuleOperationalMode } from '@prisma/client';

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

export class CreateSpedRuleDraftDto {
  @ApiPropertyOptional({
    description:
      'Definicao ITEM_PREDICATE completa. code/kind/root/source fora do escopo serao rejeitados.',
    type: Object,
  })
  @IsOptional()
  @IsObject()
  definition?: Record<string, unknown>;

  @ApiPropertyOptional({
    description:
      'Grupo de condicoes limitado a campos whitelistados de C170. Sobrescreve definition.when.',
    type: Object,
  })
  @IsOptional()
  @IsObject()
  when?: Record<string, unknown>;

  @ApiPropertyOptional({
    description:
      'Mensagem do apontamento. Tambem atualiza automaticamente o campo de saida "erro".',
    example: 'CFOP 1406 exige CST = 060, mas encontrado {{C170.CST_ICMS}}',
  })
  @IsOptional()
  @IsString()
  message?: string;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Ajuste de criterio em shadow mode',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class PublishSpedRuleVersionDto {
  @ApiPropertyOptional({
    description:
      'Versao DRAFT a publicar. Se omitido, publica o draft mais recente.',
    example: 2,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  versionId?: number;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Validado em arquivo de referencia',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class RollbackSpedRuleDto {
  @ApiPropertyOptional({
    description:
      'Versao PUBLISHED alvo. Se omitido, usa a publicada anterior a atual.',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  versionId?: number;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Divergencia encontrada em shadow mode',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateSpedRuleActiveDto {
  @ApiProperty({
    description: 'Estado operacional da regra configuravel em shadow mode.',
    example: false,
  })
  @IsBoolean()
  @ToBoolean()
  active!: boolean;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Pausada para investigacao de divergencia',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateSpedRuleModeDto {
  @ApiProperty({
    description:
      'Modo operacional da regra configuravel. CONFIGURABLE_OFFICIAL exige versao publicada e paridade recente.',
    enum: SpedRuleOperationalMode,
    example: SpedRuleOperationalMode.SHADOW,
  })
  @IsEnum(SpedRuleOperationalMode)
  mode!: SpedRuleOperationalMode;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Promovida apos dry-run sem divergencias',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class RunSpedRuleTestDto {
  @ApiProperty({
    description: 'Arquivo SPED ja enviado que sera usado no dry-run.',
    example: 123,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  arquivoAnaliseId!: number;

  @ApiPropertyOptional({
    description:
      'Versao da regra a testar. Se omitida, usa o draft mais recente ou a versao atual publicada.',
    example: 456,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  versionId?: number;
}

export class SpedRuleHistoryQueryDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}
