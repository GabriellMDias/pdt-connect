import { Type } from "class-transformer";
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, Min, MinLength } from "class-validator";
import type { DatabaseSslMode } from "@poc-report-builder/shared";

export class CreateDatabaseConnectionDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  host!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  port!: number;

  @IsString()
  database!: string;

  @IsString()
  username!: string;

  @IsString()
  password!: string;

  @IsOptional()
  @IsIn(["disable", "prefer", "require"])
  sslMode?: DatabaseSslMode;

  @IsOptional()
  @IsBoolean()
  ssl?: boolean;
}
