import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";

export class MobileBootstrapQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(128)
  @ApiPropertyOptional()
  cursor?: string;
}
