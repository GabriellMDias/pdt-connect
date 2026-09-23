import { IsOptional, IsString, IsUUID, MinLength } from "class-validator";

export class CreateReportDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @IsUUID()
  connectionId!: string;

  @IsOptional()
  @IsString()
  sql?: string;
}
