import {
  ApiExtraModels,
  ApiProperty,
  ApiPropertyOptional,
  getSchemaPath,
} from "@nestjs/swagger";
import {
  DisplayMediaType,
  DisplayPlayerState,
  DisplayScreenOrientation,
  DisplayWeatherState,
  DisplayUpdaterState,
} from "@prisma/client";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  Matches,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

const MAX_SAFE_BYTES = Number.MAX_SAFE_INTEGER;
const MAX_DATABASE_INT = 2_147_483_647;

class DeviceTelemetryDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  manufacturer?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 160 })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  model?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  androidVersion?: string | null;
}

class ApplicationTelemetryDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  version?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  build?: string | null;
}

class ScreenTelemetryDto {
  @ApiPropertyOptional({ type: "integer", nullable: true, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  widthPixels?: number | null;

  @ApiPropertyOptional({ type: "integer", nullable: true, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  heightPixels?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 40 })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  resolution?: string | null;

  @ApiPropertyOptional({
    oneOf: [
      { type: "string", enum: Object.values(DisplayScreenOrientation) },
      { type: "string", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @IsEnum(DisplayScreenOrientation)
  orientation?: DisplayScreenOrientation | null;
}

class StorageTelemetryDto {
  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  totalBytes?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  availableBytes?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  usedBytes?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  appBytes?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  imagesBytes?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  videosBytes?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  temporaryBytes?: number | null;
}

class MemoryTelemetryDto {
  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  totalBytes?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  availableBytes?: number | null;

  @ApiPropertyOptional({ type: Boolean, nullable: true })
  @IsOptional()
  @IsBoolean()
  lowMemory?: boolean | null;
}

class DisplayErrorTelemetryDto {
  @ApiProperty({ type: String, maxLength: 80 })
  @IsString()
  @MaxLength(80)
  code: string;

  @ApiProperty({ type: String, maxLength: 500 })
  @IsString()
  @MaxLength(500)
  message: string;

  @ApiProperty({ type: String, format: "date-time" })
  @IsDateString()
  occurredAt: string;
}

class ProductContentTelemetryDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 64,
    pattern: "^[a-fA-F0-9]{64}$",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-f0-9]{64}$/i)
  configuredRevision?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 64,
    pattern: "^[a-fA-F0-9]{64}$",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-f0-9]{64}$/i)
  activeRevision?: string | null;

  @ApiProperty({ type: "integer", minimum: 0, maximum: MAX_DATABASE_INT })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  storedListingCount: number;

  @ApiProperty({ type: "integer", minimum: 0, maximum: MAX_DATABASE_INT })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  productCount: number;

  @ApiProperty({ type: "integer", minimum: 0, maximum: MAX_DATABASE_INT })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  imageCount: number;

  @ApiProperty({ type: "integer", minimum: 0, maximum: MAX_SAFE_BYTES })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  imageBytes: number;

  @ApiProperty({ type: "integer", minimum: 0, maximum: MAX_DATABASE_INT })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  pendingImageDownloads: number;

  @ApiProperty({ type: "integer", minimum: 0, maximum: MAX_SAFE_BYTES })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  pendingImageBytes: number;

  @ApiPropertyOptional({ type: String, nullable: true, format: "date-time" })
  @IsOptional()
  @IsDateString()
  lastSuccessfulSyncAt?: string | null;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(DisplayErrorTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => DisplayErrorTelemetryDto)
  lastError?: DisplayErrorTelemetryDto | null;
}

class ContentTelemetryDto {
  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 1,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  configuredRevision?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 1,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  activeRevision?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, format: "date-time" })
  @IsOptional()
  @IsDateString()
  lastSuccessfulSyncAt?: string | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  associatedPlaylistCount?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  localPlaylistCount?: number | null;

  @ApiPropertyOptional({
    type: "array",
    items: { type: "string", format: "uuid" },
    maxItems: 200,
    nullable: true,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID("4", { each: true })
  activePlaylistIds?: string[];

  @ApiPropertyOptional({ type: String, nullable: true, format: "date-time" })
  @IsOptional()
  @IsDateString()
  nextScheduleChangeAt?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  timeZone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, format: "date-time" })
  @IsOptional()
  @IsDateString()
  observedAt?: string | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: -MAX_DATABASE_INT,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-MAX_DATABASE_INT)
  @Max(MAX_DATABASE_INT)
  serverClockOffsetMs?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  pendingDownloadCount?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  pendingDownloadBytes?: number | null;

  @ApiPropertyOptional({ type: Boolean, nullable: true })
  @IsOptional()
  @IsBoolean()
  insufficientStorage?: boolean | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  storageError?: string | null;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(DisplayErrorTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => DisplayErrorTelemetryDto)
  lastDownloadError?: DisplayErrorTelemetryDto | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  localImageCount?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  localVideoCount?: number | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_SAFE_BYTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  localMediaBytes?: number | null;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(ProductContentTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ProductContentTelemetryDto)
  products?: ProductContentTelemetryDto;
}

class PlayerItemTelemetryDto {
  @ApiProperty({ type: String, format: "uuid" })
  @IsUUID("4")
  playlistId: string;

  @ApiProperty({ type: String, maxLength: 200 })
  @IsString()
  @MaxLength(200)
  playlistTitle: string;

  @ApiProperty({ type: String, format: "uuid" })
  @IsUUID("4")
  mediaId: string;

  @ApiProperty({ type: String, maxLength: 255 })
  @IsString()
  @MaxLength(255)
  mediaName: string;

  @ApiProperty({ type: String, enum: DisplayMediaType })
  @IsEnum(DisplayMediaType)
  mediaType: DisplayMediaType;

  @ApiProperty({ type: String, format: "date-time" })
  @IsDateString()
  occurredAt: string;
}

class PlayerErrorTelemetryDto extends DisplayErrorTelemetryDto {
  @ApiPropertyOptional({ type: String, nullable: true, format: "uuid" })
  @IsOptional()
  @IsUUID("4")
  playlistId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, format: "uuid" })
  @IsOptional()
  @IsUUID("4")
  mediaId?: string | null;
}

class ProductPageTelemetryDto {
  @ApiProperty({ type: String, format: "uuid" })
  @IsUUID("4")
  listingId: string;

  @ApiProperty({ type: String, maxLength: 200 })
  @IsString()
  @MaxLength(200)
  listingDescription: string;

  @ApiProperty({ type: "integer", minimum: 1, maximum: MAX_DATABASE_INT })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  page: number;

  @ApiProperty({ type: "integer", minimum: 1, maximum: MAX_DATABASE_INT })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  totalPages: number;

  @ApiProperty({
    type: "array",
    items: { type: "integer", minimum: 1, maximum: MAX_DATABASE_INT },
    maxItems: 7,
    uniqueItems: true,
  })
  @IsArray()
  @ArrayMaxSize(7)
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_DATABASE_INT, { each: true })
  productIds: number[];

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 1,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  highlightedProductId?: number | null;

  @ApiProperty({ type: String, format: "date-time" })
  @IsDateString()
  occurredAt: string;
}

class PlayerTelemetryDto {
  @ApiProperty({ type: String, enum: DisplayPlayerState })
  @IsEnum(DisplayPlayerState)
  state: DisplayPlayerState;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(PlayerItemTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlayerItemTelemetryDto)
  current?: PlayerItemTelemetryDto | null;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(ProductPageTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ProductPageTelemetryDto)
  products?: ProductPageTelemetryDto | null;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(PlayerItemTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlayerItemTelemetryDto)
  lastSuccessfulItem?: PlayerItemTelemetryDto | null;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(PlayerErrorTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlayerErrorTelemetryDto)
  lastError?: PlayerErrorTelemetryDto | null;
}

class WeatherTelemetryDto {
  @ApiProperty({ type: String, enum: DisplayWeatherState })
  @IsEnum(DisplayWeatherState)
  state: DisplayWeatherState;

  @ApiPropertyOptional({ type: String, nullable: true, format: "date-time" })
  @IsOptional()
  @IsDateString()
  lastSuccessfulAt?: string | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 0,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  ageSeconds?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 180 })
  @IsOptional()
  @IsString()
  @MaxLength(180)
  location?: string | null;
}

class UpdaterTelemetryDto {
  @ApiProperty({ type: Boolean })
  @IsBoolean()
  available: boolean;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  availableVersion?: string | null;

  @ApiPropertyOptional({
    type: "integer",
    nullable: true,
    minimum: 1,
    maximum: MAX_DATABASE_INT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  availableBuild?: number | null;

  @ApiProperty({ type: String, enum: DisplayUpdaterState })
  @IsEnum(DisplayUpdaterState)
  state: DisplayUpdaterState;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  lastError?: string | null;
}

// IsOptional accepts null as well as omission; preserve that in the HTTP schema.
@ApiExtraModels(
  DeviceTelemetryDto,
  ApplicationTelemetryDto,
  ScreenTelemetryDto,
  StorageTelemetryDto,
  MemoryTelemetryDto,
  DisplayErrorTelemetryDto,
  ProductContentTelemetryDto,
  ContentTelemetryDto,
  PlayerItemTelemetryDto,
  PlayerErrorTelemetryDto,
  ProductPageTelemetryDto,
  PlayerTelemetryDto,
  WeatherTelemetryDto,
  UpdaterTelemetryDto,
)
export class DisplayHeartbeatDto {
  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(DeviceTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceTelemetryDto)
  device?: DeviceTelemetryDto;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(ApplicationTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ApplicationTelemetryDto)
  application?: ApplicationTelemetryDto;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(ScreenTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScreenTelemetryDto)
  screen?: ScreenTelemetryDto;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(StorageTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => StorageTelemetryDto)
  storage?: StorageTelemetryDto;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(MemoryTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => MemoryTelemetryDto)
  memory?: MemoryTelemetryDto;

  @ApiPropertyOptional({ type: String, nullable: true, format: "date-time" })
  @IsOptional()
  @IsDateString()
  lastConfigurationSyncAt?: string | null;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(DisplayErrorTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => DisplayErrorTelemetryDto)
  lastError?: DisplayErrorTelemetryDto | null;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(ContentTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ContentTelemetryDto)
  content?: ContentTelemetryDto;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(PlayerTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlayerTelemetryDto)
  player?: PlayerTelemetryDto | null;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(WeatherTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => WeatherTelemetryDto)
  weather?: WeatherTelemetryDto | null;

  @ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(UpdaterTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdaterTelemetryDto)
  updater?: UpdaterTelemetryDto | null;
}
