import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { LookupDisplayPairingDto } from "./lookup-display-pairing.dto";

export class LinkDisplayDto extends LookupDisplayPairingDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @ApiPropertyOptional({ example: "TV Padaria" })
  name?: string;
}
