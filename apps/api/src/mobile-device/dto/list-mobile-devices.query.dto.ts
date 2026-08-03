import { ApiPropertyOptional } from "@nestjs/swagger";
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

export const MOBILE_DEVICE_STATUSES = ["ACTIVE", "REVOKED", "BLOCKED"] as const;
export const MOBILE_DEVICE_SORT_FIELDS = [
  "name",
  "status",
  "platform",
  "appVersion",
  "registrationSource",
  "createdAt",
  "lastSeenAt",
  "lastSyncAt",
] as const;
export const SORT_DIRECTIONS = ["asc", "desc"] as const;

export type MobileDeviceSortField = (typeof MOBILE_DEVICE_SORT_FIELDS)[number];
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

function toIntArray(value: unknown): number[] | undefined {
  if (value == null || value === "") return undefined;

  const values = (Array.isArray(value) ? value : [value])
    .flatMap((chunk) => String(chunk).split(","))
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isInteger(item) && item > 0);

  return values.length > 0 ? Array.from(new Set(values)) : undefined;
}

function trimOptional(value: unknown): unknown {
  return typeof value === "string" ? value.trim() || undefined : value;
}

export class ListMobileDevicesQueryDto {
  @ApiPropertyOptional({ description: "Busca parcial pelo nome exibido do dispositivo." })
  @IsOptional()
  @Transform(({ value }) => trimOptional(value))
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({
    description: "Installation ID completo do dispositivo.",
    format: "uuid",
  })
  @IsOptional()
  @Transform(({ value }) => trimOptional(value))
  @IsUUID()
  identifier?: string;

  @ApiPropertyOptional({ enum: MOBILE_DEVICE_STATUSES })
  @IsOptional()
  @IsIn(MOBILE_DEVICE_STATUSES)
  status?: (typeof MOBILE_DEVICE_STATUSES)[number];

  @ApiPropertyOptional({ type: Number, isArray: true })
  @IsOptional()
  @Transform(({ value }) => toIntArray(value))
  storeIds?: number[];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => trimOptional(value))
  @IsString()
  @MaxLength(40)
  platform?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => trimOptional(value))
  @IsString()
  @MaxLength(40)
  appVersion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => trimOptional(value))
  @IsString()
  @MaxLength(40)
  registrationSource?: string;

  @ApiPropertyOptional({ format: "date" })
  @IsOptional()
  @IsDateString()
  lastSeenFrom?: string;

  @ApiPropertyOptional({ format: "date" })
  @IsOptional()
  @IsDateString()
  lastSeenTo?: string;

  @ApiPropertyOptional({ format: "date" })
  @IsOptional()
  @IsDateString()
  lastSyncFrom?: string;

  @ApiPropertyOptional({ format: "date" })
  @IsOptional()
  @IsDateString()
  lastSyncTo?: string;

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

  @ApiPropertyOptional({ enum: MOBILE_DEVICE_SORT_FIELDS, default: "lastSeenAt" })
  @IsOptional()
  @IsIn(MOBILE_DEVICE_SORT_FIELDS)
  sortBy: MobileDeviceSortField = "lastSeenAt";

  @ApiPropertyOptional({ enum: SORT_DIRECTIONS, default: "desc" })
  @IsOptional()
  @IsIn(SORT_DIRECTIONS)
  sortDirection: SortDirection = "desc";
}
