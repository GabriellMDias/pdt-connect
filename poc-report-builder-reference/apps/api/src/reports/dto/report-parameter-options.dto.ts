import { Type } from "class-transformer";
import { IsInt, IsObject, IsOptional, Max, Min } from "class-validator";

export class ReportParameterOptionsDto {
  @IsOptional()
  @IsObject()
  parameters?: Record<string, unknown>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}
