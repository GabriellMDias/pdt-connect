import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DailyResultLineFormat,
  DailyResultLineSourceType,
} from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { dailyResultFormat, dailyResultJson } from '../daily-result-config.schema';

export class CreateDailyResultLineConfigDto {
  @ApiProperty({ example: 'recBruta', minLength: 1 })
  @IsString()
  @IsNotEmpty()
  lineId: string;

  @ApiProperty({ example: 'RECEITA BRUTA DE VENDAS', minLength: 1 })
  @IsString()
  @IsNotEmpty()
  label: string;

  @ApiProperty({ type: 'integer', example: 1 })
  @IsInt()
  order: number;

  @ApiProperty({ enum: DailyResultLineSourceType })
  @IsEnum(DailyResultLineSourceType)
  sourceType: DailyResultLineSourceType;

  @ApiPropertyOptional(dailyResultFormat)
  @IsOptional()
  @IsEnum(DailyResultLineFormat)
  format?: DailyResultLineFormat | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  visible?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  bold?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  shade?: boolean;

  @ApiPropertyOptional({
    ...dailyResultJson,
    example: {
      sourceField: 'recBruta',
      distributionStrategy: 'PDT_RESULT_WITH_DIFFERENCE_APPORTIONMENT',
      vrDreTerms: [{ vrDreId: 6, multiplier: 1 }],
      vrExcludedAccountIds: [3435, 3430],
    },
    description:
      'vrExcludedAccountIds contém os códigos de contas ignorados nesta linha em todos os DREs vinculados.',
  })
  @IsOptional()
  sourceConfig?: unknown;

  @ApiPropertyOptional({
    ...dailyResultJson,
    example: { terms: [{ lineKey: 'recBruta', multiplier: 1 }] },
  })
  @IsOptional()
  calculationConfig?: unknown;

  @ApiPropertyOptional(dailyResultJson)
  @IsOptional()
  styleConfig?: unknown;

  @ApiPropertyOptional({ type: 'integer', nullable: true })
  @IsOptional()
  @IsInt()
  vrDreId?: number | null;

  @ApiPropertyOptional({ type: 'integer', nullable: true })
  @IsOptional()
  @IsInt()
  vrDreItemId?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  vrDreType?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  vrDreTotalizationType?: string | null;

  @ApiPropertyOptional(dailyResultJson)
  @IsOptional()
  detailConfig?: unknown;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
