import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import {
  SpedRuleKind,
  SpedRuleOperationalMode,
  SpedRuleSeverity,
  SpedRuleSource,
} from '@prisma/client';
import { ItemPredicateExceptionOperator } from '../configurable-rules/item-predicate-exceptions';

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

export class CreateSpedRuleDto {
  @ApiProperty({
    description: 'Codigo unico da analise/regra SPED.',
    example: 'CFOP1406_CSTx60',
  })
  @IsString()
  @MaxLength(120)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, {
    message:
      'code deve conter apenas letras, numeros, ponto, underline ou hifen, sem espacos.',
  })
  code!: string;

  @ApiProperty({
    description: 'Nome exibido da analise.',
    example: 'Uso e Consumo - CFOP 1406 CST Diferente de x60',
  })
  @IsString()
  @MaxLength(240)
  name!: string;

  @ApiPropertyOptional({
    description: 'Descricao administrativa da analise.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({
    description: 'Grupo configuravel da analise.',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  groupId?: number | null;

  @ApiPropertyOptional({
    description:
      'Origem da regra. Nesta etapa, CONFIGURABLE cria regras novas guiadas por DSL; FIXED_CODE guarda somente metadados.',
    enum: SpedRuleSource,
    example: SpedRuleSource.CONFIGURABLE,
  })
  @IsOptional()
  @IsEnum(SpedRuleSource)
  source?: SpedRuleSource;

  @ApiPropertyOptional({
    description: 'Tipo do motor. Nesta etapa, configuravel aceita ITEM_PREDICATE.',
    enum: SpedRuleKind,
    example: SpedRuleKind.ITEM_PREDICATE,
  })
  @IsOptional()
  @IsEnum(SpedRuleKind)
  kind?: SpedRuleKind;

  @ApiPropertyOptional({
    description: 'Severidade da analise.',
    enum: SpedRuleSeverity,
    example: SpedRuleSeverity.ERROR,
  })
  @IsOptional()
  @IsEnum(SpedRuleSeverity)
  severity?: SpedRuleSeverity;

  @ApiPropertyOptional({
    description: 'Ativa ou inativa a analise.',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  @ToBoolean()
  active?: boolean;

  @ApiPropertyOptional({
    description: 'Modo operacional inicial.',
    enum: SpedRuleOperationalMode,
    example: SpedRuleOperationalMode.DISABLED,
  })
  @IsOptional()
  @IsEnum(SpedRuleOperationalMode)
  operationalMode?: SpedRuleOperationalMode;

  @ApiPropertyOptional({
    description:
      'Definicao inicial ITEM_PREDICATE. Se informada, resultDefinition tambem e obrigatoria.',
    type: Object,
  })
  @IsOptional()
  @IsObject()
  definition?: Record<string, unknown>;

  @ApiPropertyOptional({
    description:
      'Definicao dos campos de resultado/apontamento da versao inicial.',
    type: Object,
  })
  @IsOptional()
  @IsObject()
  resultDefinition?: Record<string, unknown>;

  @ApiPropertyOptional({
    description:
      'Publica imediatamente a versao inicial validada. Se falso, cria DRAFT.',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  @ToBoolean()
  publish?: boolean;

  @ApiPropertyOptional({
    description: 'Ordem relativa de execucao/exibicao.',
    example: 170,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  executionOrder?: number;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Cadastro inicial da nova analise parametrizada',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class UpdateSpedRuleDto {
  @ApiPropertyOptional({
    description: 'Nome exibido da analise.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  name?: string;

  @ApiPropertyOptional({
    description: 'Descricao administrativa da analise.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({
    description: 'Severidade da analise.',
    enum: SpedRuleSeverity,
  })
  @IsOptional()
  @IsEnum(SpedRuleSeverity)
  severity?: SpedRuleSeverity;

  @ApiPropertyOptional({
    description: 'Ordem relativa de execucao/exibicao.',
    example: 180,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  executionOrder?: number;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class UpdateSpedRuleGroupDto {
  @ApiPropertyOptional({
    description: 'Novo grupo da analise. Envie null para remover o grupo.',
    example: 2,
    nullable: true,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  groupId?: number | null;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class DeleteSpedRuleDto {
  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Analise substituida por regra parametrizada mais ampla',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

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

export class CreateSpedRuleExceptionDto {
  @ApiProperty({
    description: 'Nome curto da excecao.',
    example: 'Itens internos sem apontamento',
  })
  @IsString()
  @MaxLength(160)
  name!: string;

  @ApiPropertyOptional({
    description: 'Descricao administrativa da excecao.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({
    description:
      'Campo whitelistado para excecao da regra ITEM_PREDICATE ou LOOKUP_PREDICATE.',
    example: 'C170.COD_ITEM',
  })
  @IsString()
  field!: string;

  @ApiProperty({
    description:
      'Operador da excecao. Aliases como equals/notEquals/in/notIn/startsWith/contains tambem sao aceitos.',
    enum: ItemPredicateExceptionOperator,
    example: ItemPredicateExceptionOperator.EQ,
  })
  @IsString()
  operator!: string;

  @ApiPropertyOptional({
    description: 'Valor unico da excecao.',
    example: '12345',
  })
  @IsOptional()
  value?: string | number;

  @ApiPropertyOptional({
    description: 'Lista de valores para IN/NOT_IN.',
    example: ['1406', '1407'],
  })
  @IsOptional()
  @IsArray()
  values?: Array<string | number>;

  @ApiPropertyOptional({
    description: 'Ativa ou inativa a excecao.',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  @ToBoolean()
  active?: boolean;

  @ApiPropertyOptional({
    description: 'Ordem de avaliacao da excecao.',
    example: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  order?: number;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class UpdateSpedRuleExceptionDto {
  @ApiPropertyOptional({
    description: 'Nome curto da excecao.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional({
    description: 'Descricao administrativa da excecao.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({
    description:
      'Campo whitelistado para excecao da regra ITEM_PREDICATE ou LOOKUP_PREDICATE.',
  })
  @IsOptional()
  @IsString()
  field?: string;

  @ApiPropertyOptional({
    description: 'Operador da excecao.',
    enum: ItemPredicateExceptionOperator,
  })
  @IsOptional()
  @IsString()
  operator?: string;

  @ApiPropertyOptional({
    description: 'Valor unico da excecao.',
  })
  @IsOptional()
  value?: string | number;

  @ApiPropertyOptional({
    description: 'Lista de valores para IN/NOT_IN.',
  })
  @IsOptional()
  @IsArray()
  values?: Array<string | number>;

  @ApiPropertyOptional({
    description: 'Ativa ou inativa a excecao.',
  })
  @IsOptional()
  @IsBoolean()
  @ToBoolean()
  active?: boolean;

  @ApiPropertyOptional({
    description: 'Ordem de avaliacao da excecao.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  order?: number;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class UpdateSpedRuleExceptionActiveDto {
  @ApiProperty({
    description: 'Ativa ou inativa a excecao.',
    example: false,
  })
  @IsBoolean()
  @ToBoolean()
  active!: boolean;

  @ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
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
