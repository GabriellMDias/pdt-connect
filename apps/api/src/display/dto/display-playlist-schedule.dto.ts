import { DisplayPlaylistScheduleType } from "@prisma/client";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from "class-validator";

const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_TIME_PATTERN = /^\d{2}:\d{2}$/;

export class DisplayPlaylistScheduleDto {
  @IsEnum(DisplayPlaylistScheduleType)
  @ApiProperty({ enum: DisplayPlaylistScheduleType })
  type: DisplayPlaylistScheduleType;

  @IsOptional()
  @Matches(LOCAL_DATE_TIME_PATTERN)
  @ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_DATE_TIME_PATTERN.source, example: "2026-09-06T12:00" })
  specificStartLocal?: string;

  @IsOptional()
  @Matches(LOCAL_DATE_TIME_PATTERN)
  @ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_DATE_TIME_PATTERN.source, example: "2026-09-09T15:00" })
  specificEndLocal?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  @ApiPropertyOptional({
    type: "array",
    items: { type: "integer", minimum: 1, maximum: 7 },
    nullable: true,
    minItems: 1,
    maxItems: 7,
    uniqueItems: true,
    example: [1, 3, 5],
    description: "ISO: 1=segunda, 7=domingo",
  })
  weekdays?: number[];

  @IsOptional()
  @Matches(LOCAL_TIME_PATTERN)
  @ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_TIME_PATTERN.source, example: "08:00" })
  dailyStartTime?: string;

  @IsOptional()
  @Matches(LOCAL_TIME_PATTERN)
  @ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_TIME_PATTERN.source, example: "18:00" })
  dailyEndTime?: string;

  @IsOptional()
  @Matches(LOCAL_DATE_PATTERN)
  @ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_DATE_PATTERN.source, example: "2026-09-06" })
  validFromLocalDate?: string;

  @IsOptional()
  @Matches(LOCAL_DATE_PATTERN)
  @ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_DATE_PATTERN.source, example: "2026-09-30" })
  validUntilLocalDate?: string;
}
