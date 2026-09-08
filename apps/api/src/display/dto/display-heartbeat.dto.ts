import { ApiPropertyOptional } from "@nestjs/swagger";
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
  @IsOptional()
  @IsString()
  @MaxLength(120)
  manufacturer?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  model?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  androidVersion?: string | null;
}

class ApplicationTelemetryDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  version?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  build?: string | null;
}

class ScreenTelemetryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  widthPixels?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  heightPixels?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  resolution?: string | null;

  @IsOptional()
  @IsEnum(DisplayScreenOrientation)
  orientation?: DisplayScreenOrientation | null;
}

class StorageTelemetryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  totalBytes?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  availableBytes?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  usedBytes?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  appBytes?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  imagesBytes?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  videosBytes?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  temporaryBytes?: number | null;
}

class MemoryTelemetryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  totalBytes?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  availableBytes?: number | null;

  @IsOptional()
  @IsBoolean()
  lowMemory?: boolean | null;
}

class DisplayErrorTelemetryDto {
  @IsString()
  @MaxLength(80)
  code: string;

  @IsString()
  @MaxLength(500)
  message: string;

  @IsDateString()
  occurredAt: string;
}

class ProductContentTelemetryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-f0-9]{64}$/i)
  configuredRevision?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-f0-9]{64}$/i)
  activeRevision?: string | null;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  storedListingCount: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  productCount: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  imageCount: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  imageBytes: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  pendingImageDownloads: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  pendingImageBytes: number;

  @IsOptional()
  @IsDateString()
  lastSuccessfulSyncAt?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => DisplayErrorTelemetryDto)
  lastError?: DisplayErrorTelemetryDto | null;
}

class ContentTelemetryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  configuredRevision?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  activeRevision?: number | null;

  @IsOptional()
  @IsDateString()
  lastSuccessfulSyncAt?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  associatedPlaylistCount?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  localPlaylistCount?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID("4", { each: true })
  activePlaylistIds?: string[];

  @IsOptional()
  @IsDateString()
  nextScheduleChangeAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  timeZone?: string | null;

  @IsOptional()
  @IsDateString()
  observedAt?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-MAX_DATABASE_INT)
  @Max(MAX_DATABASE_INT)
  serverClockOffsetMs?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  pendingDownloadCount?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  pendingDownloadBytes?: number | null;

  @IsOptional()
  @IsBoolean()
  insufficientStorage?: boolean | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  storageError?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => DisplayErrorTelemetryDto)
  lastDownloadError?: DisplayErrorTelemetryDto | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  localImageCount?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  localVideoCount?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_SAFE_BYTES)
  localMediaBytes?: number | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProductContentTelemetryDto)
  products?: ProductContentTelemetryDto;
}

class PlayerItemTelemetryDto {
  @IsUUID("4")
  playlistId: string;

  @IsString()
  @MaxLength(200)
  playlistTitle: string;

  @IsUUID("4")
  mediaId: string;

  @IsString()
  @MaxLength(255)
  mediaName: string;

  @IsEnum(DisplayMediaType)
  mediaType: DisplayMediaType;

  @IsDateString()
  occurredAt: string;
}

class PlayerErrorTelemetryDto extends DisplayErrorTelemetryDto {
  @IsOptional()
  @IsUUID("4")
  playlistId?: string | null;

  @IsOptional()
  @IsUUID("4")
  mediaId?: string | null;
}

class ProductPageTelemetryDto {
  @IsUUID("4")
  listingId: string;

  @IsString()
  @MaxLength(200)
  listingDescription: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  page: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  totalPages: number;

  @IsArray()
  @ArrayMaxSize(7)
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_DATABASE_INT, { each: true })
  productIds: number[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  highlightedProductId?: number | null;

  @IsDateString()
  occurredAt: string;
}

class PlayerTelemetryDto {
  @IsEnum(DisplayPlayerState)
  state: DisplayPlayerState;

  @IsOptional()
  @ValidateNested()
  @Type(() => PlayerItemTelemetryDto)
  current?: PlayerItemTelemetryDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProductPageTelemetryDto)
  products?: ProductPageTelemetryDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => PlayerItemTelemetryDto)
  lastSuccessfulItem?: PlayerItemTelemetryDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => PlayerErrorTelemetryDto)
  lastError?: PlayerErrorTelemetryDto | null;
}

class WeatherTelemetryDto {
  @IsEnum(DisplayWeatherState)
  state: DisplayWeatherState;

  @IsOptional()
  @IsDateString()
  lastSuccessfulAt?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DATABASE_INT)
  ageSeconds?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  location?: string | null;
}

class UpdaterTelemetryDto {
  @IsBoolean()
  available: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  availableVersion?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DATABASE_INT)
  availableBuild?: number | null;

  @IsEnum(DisplayUpdaterState)
  state: DisplayUpdaterState;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  lastError?: string | null;
}

export class DisplayHeartbeatDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceTelemetryDto)
  @ApiPropertyOptional({ type: DeviceTelemetryDto })
  device?: DeviceTelemetryDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ApplicationTelemetryDto)
  @ApiPropertyOptional({ type: ApplicationTelemetryDto })
  application?: ApplicationTelemetryDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ScreenTelemetryDto)
  @ApiPropertyOptional({ type: ScreenTelemetryDto })
  screen?: ScreenTelemetryDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StorageTelemetryDto)
  @ApiPropertyOptional({ type: StorageTelemetryDto })
  storage?: StorageTelemetryDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => MemoryTelemetryDto)
  @ApiPropertyOptional({ type: MemoryTelemetryDto })
  memory?: MemoryTelemetryDto;

  @IsOptional()
  @IsDateString()
  @ApiPropertyOptional({ nullable: true })
  lastConfigurationSyncAt?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => DisplayErrorTelemetryDto)
  @ApiPropertyOptional({ type: DisplayErrorTelemetryDto, nullable: true })
  lastError?: DisplayErrorTelemetryDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ContentTelemetryDto)
  @ApiPropertyOptional({ type: ContentTelemetryDto })
  content?: ContentTelemetryDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => PlayerTelemetryDto)
  @ApiPropertyOptional({ type: PlayerTelemetryDto, nullable: true })
  player?: PlayerTelemetryDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => WeatherTelemetryDto)
  @ApiPropertyOptional({ type: WeatherTelemetryDto, nullable: true })
  weather?: WeatherTelemetryDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => UpdaterTelemetryDto)
  @ApiPropertyOptional({ type: UpdaterTelemetryDto, nullable: true })
  updater?: UpdaterTelemetryDto | null;
}
