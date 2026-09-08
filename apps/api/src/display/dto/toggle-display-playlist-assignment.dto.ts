import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean } from "class-validator";

export class ToggleDisplayPlaylistAssignmentDto {
  @IsBoolean()
  @ApiProperty()
  active: boolean;
}
