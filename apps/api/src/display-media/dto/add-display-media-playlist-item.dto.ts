import { ApiProperty } from "@nestjs/swagger";
import { IsUUID } from "class-validator";

export class AddDisplayMediaPlaylistItemDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  mediaId: string;
}
