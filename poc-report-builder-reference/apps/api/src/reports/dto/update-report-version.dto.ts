import { IsArray, IsBoolean, IsObject, IsOptional, IsString } from "class-validator";

export class UpdateReportVersionDto {
  @IsOptional()
  @IsString()
  sqlText?: string;

  @IsOptional()
  @IsString()
  sql?: string;

  @IsOptional()
  @IsObject()
  pageConfig?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  layout?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  parameters?: unknown[];

  @IsOptional()
  @IsArray()
  fields?: unknown[];

  @IsOptional()
  @IsArray()
  variables?: unknown[];

  @IsOptional()
  @IsArray()
  groups?: unknown[];

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}
