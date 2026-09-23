import { Type } from "class-transformer";
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min, ValidateNested } from "class-validator";

const PARAMETER_TYPES = [
  "text",
  "string",
  "number",
  "integer",
  "decimal",
  "boolean",
  "date",
  "datetime",
  "time",
  "uuid",
  "select",
  "multiSelect"
] as const;

export class ReportSqlParameterDto {
  @IsString()
  name!: string;

  @IsIn(PARAMETER_TYPES)
  type!: (typeof PARAMETER_TYPES)[number];

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  defaultValue?: unknown;

  @IsOptional()
  sampleValue?: unknown;
}

export class ReportSqlRequestDto {
  @IsUUID()
  connectionId!: string;

  @IsString()
  sqlText!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReportSqlParameterDto)
  parameters?: ReportSqlParameterDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(120000)
  statementTimeoutMs?: number;
}
