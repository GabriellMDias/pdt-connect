"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisplayHeartbeatDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const MAX_SAFE_BYTES = Number.MAX_SAFE_INTEGER;
const MAX_DATABASE_INT = 2_147_483_647;
class DeviceTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], DeviceTelemetryDto.prototype, "manufacturer", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(160),
    __metadata("design:type", String)
], DeviceTelemetryDto.prototype, "model", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], DeviceTelemetryDto.prototype, "androidVersion", void 0);
class ApplicationTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], ApplicationTelemetryDto.prototype, "version", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], ApplicationTelemetryDto.prototype, "build", void 0);
class ScreenTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], ScreenTelemetryDto.prototype, "widthPixels", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], ScreenTelemetryDto.prototype, "heightPixels", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(40),
    __metadata("design:type", String)
], ScreenTelemetryDto.prototype, "resolution", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.DisplayScreenOrientation),
    __metadata("design:type", String)
], ScreenTelemetryDto.prototype, "orientation", void 0);
class StorageTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], StorageTelemetryDto.prototype, "totalBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], StorageTelemetryDto.prototype, "availableBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], StorageTelemetryDto.prototype, "usedBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], StorageTelemetryDto.prototype, "appBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], StorageTelemetryDto.prototype, "imagesBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], StorageTelemetryDto.prototype, "videosBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], StorageTelemetryDto.prototype, "temporaryBytes", void 0);
class MemoryTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], MemoryTelemetryDto.prototype, "totalBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], MemoryTelemetryDto.prototype, "availableBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], MemoryTelemetryDto.prototype, "lowMemory", void 0);
class DisplayErrorTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], DisplayErrorTelemetryDto.prototype, "code", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], DisplayErrorTelemetryDto.prototype, "message", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], DisplayErrorTelemetryDto.prototype, "occurredAt", void 0);
class ProductContentTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    (0, class_validator_1.Matches)(/^[a-f0-9]{64}$/i),
    __metadata("design:type", String)
], ProductContentTelemetryDto.prototype, "configuredRevision", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    (0, class_validator_1.Matches)(/^[a-f0-9]{64}$/i),
    __metadata("design:type", String)
], ProductContentTelemetryDto.prototype, "activeRevision", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ProductContentTelemetryDto.prototype, "storedListingCount", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ProductContentTelemetryDto.prototype, "productCount", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ProductContentTelemetryDto.prototype, "imageCount", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], ProductContentTelemetryDto.prototype, "imageBytes", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ProductContentTelemetryDto.prototype, "pendingImageDownloads", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], ProductContentTelemetryDto.prototype, "pendingImageBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], ProductContentTelemetryDto.prototype, "lastSuccessfulSyncAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => DisplayErrorTelemetryDto),
    __metadata("design:type", DisplayErrorTelemetryDto)
], ProductContentTelemetryDto.prototype, "lastError", void 0);
class ContentTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ContentTelemetryDto.prototype, "configuredRevision", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ContentTelemetryDto.prototype, "activeRevision", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], ContentTelemetryDto.prototype, "lastSuccessfulSyncAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ContentTelemetryDto.prototype, "associatedPlaylistCount", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ContentTelemetryDto.prototype, "localPlaylistCount", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(200),
    (0, class_validator_1.IsUUID)("4", { each: true }),
    __metadata("design:type", Array)
], ContentTelemetryDto.prototype, "activePlaylistIds", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], ContentTelemetryDto.prototype, "nextScheduleChangeAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], ContentTelemetryDto.prototype, "timeZone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], ContentTelemetryDto.prototype, "observedAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(-MAX_DATABASE_INT),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ContentTelemetryDto.prototype, "serverClockOffsetMs", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ContentTelemetryDto.prototype, "pendingDownloadCount", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], ContentTelemetryDto.prototype, "pendingDownloadBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ContentTelemetryDto.prototype, "insufficientStorage", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], ContentTelemetryDto.prototype, "storageError", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => DisplayErrorTelemetryDto),
    __metadata("design:type", DisplayErrorTelemetryDto)
], ContentTelemetryDto.prototype, "lastDownloadError", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ContentTelemetryDto.prototype, "localImageCount", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ContentTelemetryDto.prototype, "localVideoCount", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_SAFE_BYTES),
    __metadata("design:type", Number)
], ContentTelemetryDto.prototype, "localMediaBytes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ProductContentTelemetryDto),
    __metadata("design:type", ProductContentTelemetryDto)
], ContentTelemetryDto.prototype, "products", void 0);
class PlayerItemTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsUUID)("4"),
    __metadata("design:type", String)
], PlayerItemTelemetryDto.prototype, "playlistId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], PlayerItemTelemetryDto.prototype, "playlistTitle", void 0);
__decorate([
    (0, class_validator_1.IsUUID)("4"),
    __metadata("design:type", String)
], PlayerItemTelemetryDto.prototype, "mediaId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(255),
    __metadata("design:type", String)
], PlayerItemTelemetryDto.prototype, "mediaName", void 0);
__decorate([
    (0, class_validator_1.IsEnum)(client_1.DisplayMediaType),
    __metadata("design:type", String)
], PlayerItemTelemetryDto.prototype, "mediaType", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], PlayerItemTelemetryDto.prototype, "occurredAt", void 0);
class PlayerErrorTelemetryDto extends DisplayErrorTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)("4"),
    __metadata("design:type", String)
], PlayerErrorTelemetryDto.prototype, "playlistId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)("4"),
    __metadata("design:type", String)
], PlayerErrorTelemetryDto.prototype, "mediaId", void 0);
class ProductPageTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsUUID)("4"),
    __metadata("design:type", String)
], ProductPageTelemetryDto.prototype, "listingId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], ProductPageTelemetryDto.prototype, "listingDescription", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ProductPageTelemetryDto.prototype, "page", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ProductPageTelemetryDto.prototype, "totalPages", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(7),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(1, { each: true }),
    (0, class_validator_1.Max)(MAX_DATABASE_INT, { each: true }),
    __metadata("design:type", Array)
], ProductPageTelemetryDto.prototype, "productIds", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], ProductPageTelemetryDto.prototype, "highlightedProductId", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], ProductPageTelemetryDto.prototype, "occurredAt", void 0);
class PlayerTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsEnum)(client_1.DisplayPlayerState),
    __metadata("design:type", String)
], PlayerTelemetryDto.prototype, "state", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => PlayerItemTelemetryDto),
    __metadata("design:type", PlayerItemTelemetryDto)
], PlayerTelemetryDto.prototype, "current", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ProductPageTelemetryDto),
    __metadata("design:type", ProductPageTelemetryDto)
], PlayerTelemetryDto.prototype, "products", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => PlayerItemTelemetryDto),
    __metadata("design:type", PlayerItemTelemetryDto)
], PlayerTelemetryDto.prototype, "lastSuccessfulItem", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => PlayerErrorTelemetryDto),
    __metadata("design:type", PlayerErrorTelemetryDto)
], PlayerTelemetryDto.prototype, "lastError", void 0);
class WeatherTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsEnum)(client_1.DisplayWeatherState),
    __metadata("design:type", String)
], WeatherTelemetryDto.prototype, "state", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], WeatherTelemetryDto.prototype, "lastSuccessfulAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], WeatherTelemetryDto.prototype, "ageSeconds", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(180),
    __metadata("design:type", String)
], WeatherTelemetryDto.prototype, "location", void 0);
class UpdaterTelemetryDto {
}
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdaterTelemetryDto.prototype, "available", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(32),
    __metadata("design:type", String)
], UpdaterTelemetryDto.prototype, "availableVersion", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(MAX_DATABASE_INT),
    __metadata("design:type", Number)
], UpdaterTelemetryDto.prototype, "availableBuild", void 0);
__decorate([
    (0, class_validator_1.IsEnum)(client_1.DisplayUpdaterState),
    __metadata("design:type", String)
], UpdaterTelemetryDto.prototype, "state", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], UpdaterTelemetryDto.prototype, "lastError", void 0);
class DisplayHeartbeatDto {
}
exports.DisplayHeartbeatDto = DisplayHeartbeatDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => DeviceTelemetryDto),
    (0, swagger_1.ApiPropertyOptional)({ type: DeviceTelemetryDto }),
    __metadata("design:type", DeviceTelemetryDto)
], DisplayHeartbeatDto.prototype, "device", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ApplicationTelemetryDto),
    (0, swagger_1.ApiPropertyOptional)({ type: ApplicationTelemetryDto }),
    __metadata("design:type", ApplicationTelemetryDto)
], DisplayHeartbeatDto.prototype, "application", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ScreenTelemetryDto),
    (0, swagger_1.ApiPropertyOptional)({ type: ScreenTelemetryDto }),
    __metadata("design:type", ScreenTelemetryDto)
], DisplayHeartbeatDto.prototype, "screen", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => StorageTelemetryDto),
    (0, swagger_1.ApiPropertyOptional)({ type: StorageTelemetryDto }),
    __metadata("design:type", StorageTelemetryDto)
], DisplayHeartbeatDto.prototype, "storage", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => MemoryTelemetryDto),
    (0, swagger_1.ApiPropertyOptional)({ type: MemoryTelemetryDto }),
    __metadata("design:type", MemoryTelemetryDto)
], DisplayHeartbeatDto.prototype, "memory", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    (0, swagger_1.ApiPropertyOptional)({ nullable: true }),
    __metadata("design:type", String)
], DisplayHeartbeatDto.prototype, "lastConfigurationSyncAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => DisplayErrorTelemetryDto),
    (0, swagger_1.ApiPropertyOptional)({ type: DisplayErrorTelemetryDto, nullable: true }),
    __metadata("design:type", DisplayErrorTelemetryDto)
], DisplayHeartbeatDto.prototype, "lastError", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ContentTelemetryDto),
    (0, swagger_1.ApiPropertyOptional)({ type: ContentTelemetryDto }),
    __metadata("design:type", ContentTelemetryDto)
], DisplayHeartbeatDto.prototype, "content", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => PlayerTelemetryDto),
    (0, swagger_1.ApiPropertyOptional)({ type: PlayerTelemetryDto, nullable: true }),
    __metadata("design:type", PlayerTelemetryDto)
], DisplayHeartbeatDto.prototype, "player", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => WeatherTelemetryDto),
    (0, swagger_1.ApiPropertyOptional)({ type: WeatherTelemetryDto, nullable: true }),
    __metadata("design:type", WeatherTelemetryDto)
], DisplayHeartbeatDto.prototype, "weather", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => UpdaterTelemetryDto),
    (0, swagger_1.ApiPropertyOptional)({ type: UpdaterTelemetryDto, nullable: true }),
    __metadata("design:type", UpdaterTelemetryDto)
], DisplayHeartbeatDto.prototype, "updater", void 0);
//# sourceMappingURL=display-heartbeat.dto.js.map