import { IsArray, IsObject, IsOptional, IsString } from "class-validator";

export class UpdateDesignerDto {
  @IsOptional()
  @IsString()
  sql?: string;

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
