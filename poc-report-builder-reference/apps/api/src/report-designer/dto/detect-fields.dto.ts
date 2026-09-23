import { IsObject, IsOptional, IsString } from "class-validator";

export class DetectFieldsDto {
  @IsOptional()
  @IsString()
  sql?: string;

  @IsOptional()
  @IsObject()
  parameterValues?: Record<string, unknown>;
}
