import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from "class-validator";

export class ProvisionMobileDeviceDto {
  @IsUUID()
  @ApiProperty()
  installationId: string;

  @IsString()
  @MaxLength(120)
  @ApiProperty()
  deviceName: string;

  @IsIn(["android", "ios"])
  @ApiProperty({ enum: ["android", "ios"] })
  platform: "android" | "ios";

  @IsOptional()
  @IsString()
  @MaxLength(40)
  @ApiPropertyOptional()
  appVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @ApiPropertyOptional()
  deviceModel?: string;

  @IsArray()
  @ArrayMinSize(1)
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @ApiProperty({ type: Number, isArray: true })
  storeIds: number[];
}
