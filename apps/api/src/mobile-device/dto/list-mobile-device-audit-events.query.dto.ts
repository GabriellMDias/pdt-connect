import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { SORT_DIRECTIONS, SortDirection } from "./list-mobile-devices.query.dto";

function trimOptional(value: unknown): unknown {
  return typeof value === "string" ? value.trim() || undefined : value;
}

export class ListMobileDeviceAuditEventsQueryDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  deviceId!: string;

  @ApiProperty({ format: "date" })
  @IsDateString()
  initialDate!: string;

  @ApiProperty({ format: "date" })
  @IsDateString()
  finalDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => trimOptional(value))
  @IsString()
  @MaxLength(120)
  eventType?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;

  @ApiPropertyOptional({ enum: SORT_DIRECTIONS, default: "desc" })
  @IsOptional()
  @IsIn(SORT_DIRECTIONS)
  sortDirection: SortDirection = "desc";
}
