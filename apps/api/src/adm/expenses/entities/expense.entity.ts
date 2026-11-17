import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { StoreEntity } from "src/config/stores/entities/store.entity";

export class ExpenseEntity {
  @ApiProperty({ type: 'integer' })
  id: number;

  @ApiProperty({ type: 'integer' })
  storeId: number;

  @ApiProperty({ type: String, format: "date-time" })
  date: Date;

  @ApiProperty()
  description: string;

  @ApiProperty({ type: 'integer' })
  expenseTypeId: number;

  @ApiProperty()
  value: number;

}

export class ExpenseDetailEntity extends ExpenseEntity {
  @ApiProperty({ type: StoreEntity })
  store: StoreEntity;
}

export class ExpenseErrorEntity {
  @ApiProperty({ type: 'integer' })
  statusCode: number;

  @ApiProperty({ oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] })
  message: string | string[];

  @ApiPropertyOptional()
  error?: string;
}

