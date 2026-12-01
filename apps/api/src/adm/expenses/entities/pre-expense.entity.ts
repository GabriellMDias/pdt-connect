import { ApiProperty } from "@nestjs/swagger";


export class PreExpenseEntity {
  @ApiProperty({ type: 'integer' })
  id: number;

  @ApiProperty({ type: 'integer' })
  storeId: number;

  @ApiProperty()
  description: string;

  @ApiProperty({ type: 'integer' })
  expenseTypeId: number;

  @ApiProperty()
  isActived: boolean;
}

