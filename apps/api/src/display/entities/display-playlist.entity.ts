import { ApiProperty } from "@nestjs/swagger";
import { DisplayPlaylistScheduleType } from "@prisma/client";

class DisplayPlaylistScheduleEntity {
  @ApiProperty({ enum: DisplayPlaylistScheduleType })
  type!: DisplayPlaylistScheduleType;

  @ApiProperty({ type: String, nullable: true, example: "2026-11-19T10:00" })
  specificStartLocal!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "2026-11-19T18:00" })
  specificEndLocal!: string | null;

  @ApiProperty({ type: "array", items: { type: "integer", minimum: 1, maximum: 7 }, uniqueItems: true })
  weekdays!: number[];

  @ApiProperty({ type: String, nullable: true, example: "22:00" })
  dailyStartTime!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "02:00" })
  dailyEndTime!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "2026-11-19" })
  validFromLocalDate!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "2026-11-26" })
  validUntilLocalDate!: string | null;
}

class DisplayAssignedPlaylistEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: "integer" })
  defaultDisplaySeconds!: number;

  @ApiProperty({ type: "integer", minimum: 0 })
  mediaCount!: number;

  @ApiProperty({ pattern: "^[0-9]+$", description: "Bytes de mídias distintas na playlist, como texto decimal." })
  totalSizeBytes!: string;
}

class DisplayPlaylistAssignmentEntity {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: "integer", minimum: 0 })
  position!: number;

  @ApiProperty()
  active!: boolean;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;

  @ApiProperty({ type: DisplayPlaylistScheduleEntity })
  schedule!: DisplayPlaylistScheduleEntity;

  @ApiProperty({ type: DisplayAssignedPlaylistEntity })
  playlist!: DisplayAssignedPlaylistEntity;
}

export class DisplayPlaylistsEntity {
  @ApiProperty({ format: "uuid" })
  displayId!: string;

  @ApiProperty({ type: "integer" })
  configurationRevision!: number;

  @ApiProperty({ type: "integer" })
  contentRevision!: number;

  @ApiProperty({ type: String, nullable: true })
  timeZone!: string | null;

  @ApiProperty({ type: String, nullable: true })
  locationState!: string | null;

  @ApiProperty({ type: "integer", nullable: true })
  locationCityCode!: number | null;

  @ApiProperty({ type: String, nullable: true })
  locationCityName!: string | null;

  @ApiProperty({ type: [DisplayPlaylistAssignmentEntity] })
  items!: DisplayPlaylistAssignmentEntity[];
}
