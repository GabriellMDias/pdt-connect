import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsOptional, IsUUID, ValidateNested } from "class-validator";
import { DisplayPlaylistScheduleDto } from "./display-playlist-schedule.dto";

export class CreateDisplayPlaylistAssignmentDto {
  @IsUUID()
  @ApiProperty({ format: "uuid" })
  playlistId: string;

  @IsOptional()
  @IsBoolean()
  @ApiPropertyOptional({ type: Boolean, default: true, nullable: true })
  active?: boolean = true;

  @ValidateNested()
  @Type(() => DisplayPlaylistScheduleDto)
  @ApiProperty({ type: DisplayPlaylistScheduleDto })
  schedule: DisplayPlaylistScheduleDto;
}
