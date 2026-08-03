import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";

export const MOBILE_DEVICE_NAME_MAX_LENGTH = 120;

export class UpdateOwnMobileDeviceDto {
  @Transform(({ value }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(MOBILE_DEVICE_NAME_MAX_LENGTH)
  @Matches(/^[^\u0000-\u001F\u007F-\u009F]*$/u, {
    message: "name não pode conter caracteres de controle.",
  })
  @ApiProperty({
    maxLength: MOBILE_DEVICE_NAME_MAX_LENGTH,
    description: "Nome exibido para identificar esta instalação.",
  })
  name: string;
}
