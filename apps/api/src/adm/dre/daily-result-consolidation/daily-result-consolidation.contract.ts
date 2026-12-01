import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MonthlyResultConsolidationStatus } from '@prisma/client';
import { DreEntity } from '../entities/dre.entity';
import type { FiscalIntegrationRangeValidation } from 'src/fiscal/integration/fiscal-integration-status.service';

class ConsolidationPeriodEntity {
  @ApiProperty({ format: 'date' }) initialDate: string;
  @ApiProperty({ format: 'date' }) finalDate: string;
}

class FiscalConsolidationCheckEntity implements FiscalIntegrationRangeValidation {
  @ApiProperty({ enum: ['OK', 'ERROR'] }) status: 'OK' | 'ERROR';
  @ApiProperty({ type: 'array', items: { type: 'string', format: 'date' } })
  missingDates: string[];
  @ApiProperty({ type: 'array', items: { type: 'string', format: 'date' } })
  notFinalizedDates: string[];
}

export class FiscalConsolidationErrorEntity {
  @ApiProperty() message: string;
  @ApiProperty({ type: FiscalConsolidationCheckEntity })
  fiscalIntegration: FiscalConsolidationCheckEntity;
}

class ConsolidationTermEntity {
  @ApiProperty({ type: 'integer' }) vrDreId: number;
  @ApiProperty({ enum: [1, -1] }) multiplier: 1 | -1;
  @ApiProperty({ type: String, nullable: true }) lineDescription: string | null;
  @ApiProperty() rawDebitValue: number;
  @ApiProperty() rawCreditValue: number;
  @ApiProperty() rawValue: number;
  @ApiProperty() debitValue: number;
  @ApiProperty() creditValue: number;
  @ApiProperty() value: number;
}

class ConsolidationCostCenterEntity {
  @ApiProperty({ type: 'integer' }) storeId: number;
  @ApiProperty({ type: 'integer' }) costCenterId: number;
  @ApiProperty() currentValue: number;
  @ApiProperty() participation: number;
  @ApiPropertyOptional() vrMasterValue?: number;
  @ApiPropertyOptional() vrMasterAllocatedValue?: number;
  @ApiPropertyOptional() unallocatedAdjustment?: number;
  @ApiProperty() adjustment: number;
  @ApiProperty() consolidatedValue: number;
}

class ConsolidationLineEntity {
  @ApiProperty() lineId: string;
  @ApiProperty() label: string;
  @ApiProperty({ type: String, nullable: true }) sourceField: string | null;
  @ApiProperty({
    oneOf: [{
      type: 'string',
      nullable: true,
      enum: [
        'PDT_RESULT_WITH_DIFFERENCE_APPORTIONMENT',
        'VRMASTER_COST_CENTER_BASE_WITH_FALLBACK_APPORTIONMENT',
        'VRMASTER_COST_CENTER_EXACT',
        null,
      ],
    }],
  })
  distributionStrategy: string | null;
  @ApiProperty({ type: [ConsolidationTermEntity] }) vrDreTerms: ConsolidationTermEntity[];
  @ApiProperty() pdtConnectTotal: number;
  @ApiProperty() vrMasterTotal: number;
  @ApiProperty() vrMasterDebitTotal: number;
  @ApiProperty() vrMasterCreditTotal: number;
  @ApiProperty() vrMasterNetTotal: number;
  @ApiProperty() vrMasterAllocatedTotal: number;
  @ApiProperty() unallocatedValue: number;
  @ApiProperty() apportionedValue: number;
  @ApiProperty() difference: number;
  @ApiProperty({ type: [ConsolidationCostCenterEntity] }) costCenters: ConsolidationCostCenterEntity[];
  @ApiProperty() finalTotal: number;
  @ApiProperty() roundingResidualApplied: number;
  @ApiProperty({ type: [String] }) warnings: string[];
  @ApiPropertyOptional() blockedReason?: string;
}

export class DailyResultConsolidationPreviewEntity {
  @ApiProperty({ format: 'date' }) month: string;
  @ApiProperty({ type: 'integer' }) storeId: number;
  @ApiProperty({ type: ConsolidationPeriodEntity }) period: ConsolidationPeriodEntity;
  @ApiProperty({ type: FiscalConsolidationCheckEntity })
  fiscalIntegration: FiscalConsolidationCheckEntity;
  @ApiProperty({ type: [ConsolidationLineEntity] }) lines: ConsolidationLineEntity[];
  @ApiProperty({ oneOf: [{ type: 'boolean', enum: [false] }] }) writesEnabled: false;
}

class ConsolidationWriteCountsEntity {
  @ApiProperty({ type: 'integer', minimum: 0 }) created: number;
  @ApiProperty({ type: 'integer', minimum: 0 }) updated: number;
  @ApiProperty({ type: 'integer', minimum: 0 }) costCenterCount: number;
}

class ConfirmedConsolidationEntity {
  @ApiProperty({ enum: ['CONSOLIDATED'] }) status: 'CONSOLIDATED';
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  consolidatedAt: string | null;
  @ApiProperty({ type: 'integer', nullable: true }) consolidatedByUserId: number | null;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
}

export class DailyResultConsolidationReceiptEntity {
  @ApiProperty({ format: 'date' }) month: string;
  @ApiProperty({ type: 'integer' }) storeId: number;
  @ApiProperty({ enum: ['CONSOLIDATED'] }) status: 'CONSOLIDATED';
  @ApiProperty({ enum: ['EXPLICIT_STATUS'] }) source: 'EXPLICIT_STATUS';
  @ApiProperty({ oneOf: [{ type: 'boolean', enum: [true] }] }) writesEnabled: true;
  @ApiProperty({ type: ConsolidationWriteCountsEntity }) monthlyResult: ConsolidationWriteCountsEntity;
  @ApiProperty({ type: ConfirmedConsolidationEntity }) consolidation: ConfirmedConsolidationEntity;
  @ApiProperty({ type: [String] }) persistedFields: (keyof DreEntity)[];
  @ApiProperty({ type: DreEntity }) totals: DreEntity;
  @ApiProperty({ type: [String] }) warnings: string[];
}

export class MonthlyResultConsolidationStatusEntity {
  @ApiProperty({ type: 'integer' }) storeId: number;
  @ApiProperty() storeName: string;
  @ApiProperty({ format: 'date' }) month: string;
  @ApiProperty({ enum: MonthlyResultConsolidationStatus }) status: MonthlyResultConsolidationStatus;
  @ApiProperty() isConsolidated: boolean;
  @ApiProperty({ enum: ['EXPLICIT_STATUS', 'INFERRED_FROM_MONTHLY_RESULT', 'NONE'] })
  source: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  consolidatedAt: string | null;
  @ApiProperty({ type: 'integer', nullable: true }) consolidatedByUserId: number | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  reversedAt: string | null;
  @ApiProperty({ type: 'integer', nullable: true }) reversedByUserId: number | null;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
}

export class MonthlyResultConsolidationReversalEntity extends MonthlyResultConsolidationStatusEntity {
  @ApiProperty({ type: 'integer', minimum: 0 }) monthlyResultRowsPreserved: number;
  @ApiProperty({ type: 'integer', enum: [0] }) monthlyResultRowsDeleted: number;
}
