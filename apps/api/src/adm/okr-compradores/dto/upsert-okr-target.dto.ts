import { IsDateString, IsEnum, IsInt, IsNumber, Max, Min } from "class-validator";

export class UpsertOkrTargetDto {
  @IsInt() mercadologico1!: number;
  @IsEnum(["WEEKLY", "MONTHLY"]) periodType!: "WEEKLY" | "MONTHLY";
  @IsDateString() referenceDate!: string;
  @IsNumber() @Min(0) @Max(100) marginOnSale!: number;
}
