import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ValidateNested } from "class-validator";
import { DisplayPlaylistScheduleDto } from "./display-playlist-schedule.dto";

export class UpdateDisplayPlaylistAssignmentDto {
  @ValidateNested()
  @Type(() => DisplayPlaylistScheduleDto)
  @ApiProperty({ type: DisplayPlaylistScheduleDto })
  schedule: DisplayPlaylistScheduleDto;
}
