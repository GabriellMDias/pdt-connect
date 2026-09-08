import { ApiProperty } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import {
  DISPLAY_MEDIA_DEFAULT_PLAYLIST_SECONDS,
  DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS,
} from "../display-media.config";

export class CreateDisplayMediaPlaylistDto {
  @ApiProperty({ example: "Ofertas da semana" })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title: string;

  @ApiProperty({
    default: DISPLAY_MEDIA_DEFAULT_PLAYLIST_SECONDS,
    minimum: 1,
    maximum: DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS)
  defaultDisplaySeconds: number = DISPLAY_MEDIA_DEFAULT_PLAYLIST_SECONDS;
}
