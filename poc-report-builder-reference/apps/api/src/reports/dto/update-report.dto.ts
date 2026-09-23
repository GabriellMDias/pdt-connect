import { IsArray, IsBoolean, IsObject, IsOptional, IsString, IsUUID, MinLength } from "class-validator";

export class UpdateReportDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsString()
  @IsUUID()
  connectionId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  sql?: string | null;

  @IsOptional()
  @IsArray()
  fields?: unknown[];

  @IsOptional()
  @IsArray()
  parameters?: unknown[];

  @IsOptional()
  @IsArray()
  variables?: unknown[];

  @IsOptional()
  @IsArray()
  groups?: unknown[];

  @IsOptional()
  @IsObject()
  layout?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  pageConfig?: Record<string, unknown>;
}
