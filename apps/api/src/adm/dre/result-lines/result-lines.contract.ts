import { ApiExtraModels, ApiProperty, getSchemaPath } from '@nestjs/swagger';

class ResultLineAmountsEntity {
  @ApiProperty() debitValue: number;
  @ApiProperty() creditValue: number;
  @ApiProperty() value: number;
}

class ResultLineDetailEntity extends ResultLineAmountsEntity {
  @ApiProperty({ format: 'date' }) date: string;
  @ApiProperty({ type: 'integer' }) storeId: number;
  @ApiProperty({ type: 'integer', nullable: true }) costCenterId: number | null;
  @ApiProperty() origin: string;
  @ApiProperty() description: string;
}

class AccountingResultLineDetailEntity extends ResultLineDetailEntity {
  @ApiProperty({ enum: ['CONSOLIDATED'] }) source: 'CONSOLIDATED';
  @ApiProperty({ type: 'integer', nullable: true }) sourceStoreId: number | null;
  @ApiProperty({ type: 'integer', nullable: true }) allocationStoreId: number | null;
  @ApiProperty({ type: 'integer', nullable: true }) allocationCostCenterId: number | null;
  @ApiProperty({ type: Number, nullable: true }) allocationPercent: number | null;
  @ApiProperty({ type: 'integer' }) accountId: number;
  @ApiProperty({ type: String, nullable: true }) accountDescription: string | null;
  @ApiProperty({ type: String, nullable: true }) dreLineDescription: string | null;
}

class OperationalResultLineDetailEntity extends ResultLineDetailEntity {
  @ApiProperty({ enum: ['NOT_CONSOLIDATED'] }) source: 'NOT_CONSOLIDATED';
}

@ApiExtraModels(AccountingResultLineDetailEntity, OperationalResultLineDetailEntity)
export class ResultLineDetailsEntity {
  @ApiProperty() lineId: string;
  @ApiProperty() label: string;
  @ApiProperty({ type: 'integer', enum: [1] }) detailLevel: 1;
  @ApiProperty({ oneOf: [{ type: 'boolean', enum: [false] }] }) writesEnabled: false;
  @ApiProperty({
    type: 'array',
    items: {
      oneOf: [
        { $ref: getSchemaPath(AccountingResultLineDetailEntity) },
        { $ref: getSchemaPath(OperationalResultLineDetailEntity) },
      ],
    },
  })
  items: (AccountingResultLineDetailEntity | OperationalResultLineDetailEntity)[];
  @ApiProperty({ type: ResultLineAmountsEntity }) totals: ResultLineAmountsEntity;
}
