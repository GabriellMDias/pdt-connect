import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DailyResultLineConfig,
  DailyResultLineFormat,
  DailyResultLineSourceType,
  Prisma,
} from '@prisma/client';
import { dailyResultFormat, dailyResultJson } from '../daily-result-config.schema';

export class DailyResultLineConfigEntity implements DailyResultLineConfig {
  @ApiProperty({ type: 'integer' })
  id: number;

  @ApiProperty()
  lineId: string;

  @ApiProperty()
  label: string;

  @ApiProperty({ type: 'integer' })
  order: number;

  @ApiProperty({ enum: DailyResultLineSourceType })
  sourceType: DailyResultLineSourceType;

  @ApiProperty(dailyResultFormat)
  format: DailyResultLineFormat | null;

  @ApiProperty()
  visible: boolean;

  @ApiProperty()
  bold: boolean;

  @ApiProperty()
  shade: boolean;

  @ApiProperty(dailyResultJson)
  sourceConfig: Prisma.JsonValue | null;

  @ApiProperty(dailyResultJson)
  calculationConfig: Prisma.JsonValue | null;

  @ApiProperty(dailyResultJson)
  styleConfig: Prisma.JsonValue | null;

  @ApiProperty({ type: 'integer', nullable: true })
  vrDreId: number | null;

  @ApiProperty({ type: 'integer', nullable: true })
  vrDreItemId: number | null;

  @ApiProperty({ type: String, nullable: true })
  vrDreType: string | null;

  @ApiProperty({ type: String, nullable: true })
  vrDreTotalizationType: string | null;

  @ApiProperty(dailyResultJson)
  detailConfig: Prisma.JsonValue | null;

  @ApiProperty()
  active: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

class VrMasterDreAccountEntity {
  @ApiProperty({ type: 'integer' })
  id: number;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;
}

export class VrMasterDreOptionEntity {
  @ApiProperty({ type: 'integer' })
  id: number;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({ type: 'integer', nullable: true })
  type: number | null;

  @ApiProperty({ type: Boolean, nullable: true })
  title: boolean | null;

  @ApiProperty({ type: 'integer', nullable: true })
  order: number | null;

  @ApiProperty({ type: 'integer', nullable: true })
  totalizationType: number | null;

  @ApiProperty({ type: 'integer', minimum: 0 })
  itemCount: number;

  @ApiProperty({ type: 'integer', minimum: 0 })
  accountItemCount: number;

  @ApiProperty({ type: 'integer', minimum: 0 })
  groupItemCount: number;

  @ApiProperty({ type: [VrMasterDreAccountEntity] })
  accounts: VrMasterDreAccountEntity[];

  @ApiProperty({ enum: ['Conta', 'Grupo', 'Outro'] })
  typeLabel: string;

  @ApiProperty({ type: String, nullable: true })
  totalizationTypeLabel: string | null;
}

export class DailyResultDefaultsEntity {
  @ApiProperty({ type: 'integer', minimum: 0 })
  count: number;

  @ApiProperty({ type: [DailyResultLineConfigEntity] })
  lines: DailyResultLineConfigEntity[];
}

export class DailyResultConfigErrorEntity {
  @ApiProperty({ type: 'integer' })
  statusCode: number;

  @ApiProperty({ oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] })
  message: string | string[];

  @ApiPropertyOptional()
  error?: string;
}
