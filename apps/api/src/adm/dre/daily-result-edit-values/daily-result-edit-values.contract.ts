import { ApiExtraModels, ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { DailyResultLineFormat, DailyResultLineSourceType } from '@prisma/client';
import { DreEntity } from '../entities/dre.entity';
import { dailyResultFormat } from '../daily-result-config/daily-result-config.schema';

class DailyResultEditScopeEntity {
  @ApiProperty({ format: 'date' }) month: string;
  @ApiProperty({ type: 'integer' }) storeId: number;
  @ApiProperty({ enum: ['MonthlyResult'] }) sourceModel: 'MonthlyResult';
  @ApiProperty({ oneOf: [{ type: 'boolean', enum: [true] }] })
  createsMonthlyResultWhenMissing: true;
}

class DailyResultEditLineEntity {
  @ApiProperty({ type: 'integer' }) id: number;
  @ApiProperty() lineId: string;
  @ApiProperty() label: string;
  @ApiProperty({ type: 'integer' }) order: number;
  @ApiProperty({ enum: DailyResultLineSourceType }) sourceType: DailyResultLineSourceType;
  @ApiProperty(dailyResultFormat) format: DailyResultLineFormat | null;
  @ApiProperty() visible: boolean;
  @ApiProperty() bold: boolean;
  @ApiProperty() shade: boolean;
  @ApiProperty({ type: String, nullable: true }) sourceField: keyof DreEntity | null;
  @ApiProperty() editable: boolean;
  @ApiProperty({ type: String, nullable: true }) readonlyReason: string | null;
}

class DailyResultEditCellEntity {
  @ApiProperty() value: number;
  @ApiProperty() editable: boolean;
  @ApiProperty({ type: String, nullable: true }) field: keyof DreEntity | null;
  @ApiProperty({ type: String, nullable: true }) readonlyReason: string | null;
}

@ApiExtraModels(DailyResultEditCellEntity)
class DailyResultEditMatrixEntity {
  @ApiProperty({ type: DreEntity }) directValues: DreEntity;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } })
  values: Record<string, number>;
  @ApiProperty({ type: 'object', additionalProperties: { $ref: getSchemaPath(DailyResultEditCellEntity) } })
  cells: Record<string, DailyResultEditCellEntity>;
}

class DailyResultEditCostCenterEntity extends DailyResultEditMatrixEntity {
  @ApiProperty({ type: 'integer' }) costCenterId: number;
  @ApiProperty() costCenterName: string;
  @ApiProperty({ type: Boolean, nullable: true }) activeStatus: boolean | null;
  @ApiProperty({ type: 'integer', nullable: true }) monthlyResultId: number | null;
  @ApiProperty() hasMonthlyResult: boolean;
  @ApiProperty({ type: 'integer', minimum: 0 }) duplicateMonthlyResultCount: number;
  @ApiProperty() hasDuplicateMonthlyResults: boolean;
}

export class DailyResultEditableValuesEntity extends DailyResultEditScopeEntity {
  @ApiProperty() storeName: string;
  @ApiProperty({ enum: ['DIRECT_FIELD'] }) editableSourceType: 'DIRECT_FIELD';
  @ApiProperty({ type: [String] }) editableFields: (keyof DreEntity)[];
  @ApiProperty({ oneOf: [{ type: 'boolean', enum: [true] }] })
  calculatedLinesReadonly: true;
  @ApiProperty({ oneOf: [{ type: 'boolean', enum: [true] }] })
  affectsConsolidationInferenceWhenCreated: true;
  @ApiProperty({ type: [DailyResultEditLineEntity] }) lines: DailyResultEditLineEntity[];
  @ApiProperty({ type: [DailyResultEditCostCenterEntity] }) costCenters: DailyResultEditCostCenterEntity[];
  @ApiProperty({ type: DailyResultEditMatrixEntity }) total: DailyResultEditMatrixEntity;
}

class DailyResultAppliedEditEntity {
  @ApiProperty({ type: 'integer' }) monthlyResultId: number;
  @ApiProperty({ type: 'integer' }) costCenterId: number;
  @ApiProperty({ type: String, nullable: true }) lineId: string | null;
  @ApiProperty({ type: String }) field: keyof DreEntity;
  @ApiProperty({ type: Number, nullable: true }) previousValue: number | null;
  @ApiProperty() newValue: number;
  @ApiProperty({ enum: ['CREATED', 'UPDATED'] }) action: 'CREATED' | 'UPDATED';
}

export class DailyResultEditReceiptEntity extends DailyResultEditScopeEntity {
  @ApiProperty({ type: 'integer', minimum: 0 }) createdRows: number;
  @ApiProperty({ type: 'integer', minimum: 0 }) updatedRows: number;
  @ApiProperty({ type: 'integer', minimum: 0 }) skippedChanges: number;
  @ApiProperty({ type: [DailyResultAppliedEditEntity] }) appliedChanges: DailyResultAppliedEditEntity[];
  @ApiProperty() affectedConsolidationInference: boolean;
}
