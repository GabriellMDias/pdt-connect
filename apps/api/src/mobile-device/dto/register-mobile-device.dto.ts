import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBase64,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

export class RegisterMobileDeviceDto {
  @IsUUID()
  @ApiProperty()
  installationId: string;

  @IsString()
  @MinLength(1)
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

  @IsBase64()
  @MaxLength(128)
  @ApiProperty({ description: "Material secreto gerado e protegido pela instalacao." })
  registrationKey: string;

  @IsArray()
  @ArrayMaxSize(100)
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @ApiPropertyOptional({ type: Number, isArray: true, default: [] })
  storeIds: number[] = [];
}
