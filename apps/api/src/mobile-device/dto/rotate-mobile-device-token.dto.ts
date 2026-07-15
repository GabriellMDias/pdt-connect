import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class RotateMobileDeviceTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  @ApiProperty()
  deviceRefreshToken: string;
}
