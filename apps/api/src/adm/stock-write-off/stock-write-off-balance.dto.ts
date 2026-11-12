import { Type } from "class-transformer";
import { IsInt, IsString, Matches, Max, Min } from "class-validator";

export class StockWriteOffBalanceDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  actorUserId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  storeId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  productId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  reasonId: number;

  @IsString()
  @Matches(/^[1-9]\d{3}-\d{2}-\d{2}$/)
  movementDate: string;
}
