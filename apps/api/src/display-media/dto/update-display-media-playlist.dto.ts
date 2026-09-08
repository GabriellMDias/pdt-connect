import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS } from "../display-media.config";

export class UpdateDisplayMediaPlaylistDto {
  @ApiPropertyOptional({ example: "Ofertas do fim de semana" })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS)
  defaultDisplaySeconds?: number;
}
