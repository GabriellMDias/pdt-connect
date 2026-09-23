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
exports.DisplayPlaylistScheduleDto = void 0;
const client_1 = require("@prisma/client");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_TIME_PATTERN = /^\d{2}:\d{2}$/;
class DisplayPlaylistScheduleDto {
}
exports.DisplayPlaylistScheduleDto = DisplayPlaylistScheduleDto;
__decorate([
    (0, class_validator_1.IsEnum)(client_1.DisplayPlaylistScheduleType),
    (0, swagger_1.ApiProperty)({ enum: client_1.DisplayPlaylistScheduleType }),
    __metadata("design:type", String)
], DisplayPlaylistScheduleDto.prototype, "type", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(LOCAL_DATE_TIME_PATTERN),
    (0, swagger_1.ApiPropertyOptional)({ example: "2026-09-06T12:00" }),
    __metadata("design:type", String)
], DisplayPlaylistScheduleDto.prototype, "specificStartLocal", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(LOCAL_DATE_TIME_PATTERN),
    (0, swagger_1.ApiPropertyOptional)({ example: "2026-09-09T15:00" }),
    __metadata("design:type", String)
], DisplayPlaylistScheduleDto.prototype, "specificEndLocal", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(7),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(1, { each: true }),
    (0, class_validator_1.Max)(7, { each: true }),
    (0, swagger_1.ApiPropertyOptional)({
        example: [1, 3, 5],
        description: "ISO: 1=segunda, 7=domingo",
    }),
    __metadata("design:type", Array)
], DisplayPlaylistScheduleDto.prototype, "weekdays", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(LOCAL_TIME_PATTERN),
    (0, swagger_1.ApiPropertyOptional)({ example: "08:00" }),
    __metadata("design:type", String)
], DisplayPlaylistScheduleDto.prototype, "dailyStartTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(LOCAL_TIME_PATTERN),
    (0, swagger_1.ApiPropertyOptional)({ example: "18:00" }),
    __metadata("design:type", String)
], DisplayPlaylistScheduleDto.prototype, "dailyEndTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(LOCAL_DATE_PATTERN),
    (0, swagger_1.ApiPropertyOptional)({ example: "2026-09-06" }),
    __metadata("design:type", String)
], DisplayPlaylistScheduleDto.prototype, "validFromLocalDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(LOCAL_DATE_PATTERN),
    (0, swagger_1.ApiPropertyOptional)({ example: "2026-09-30" }),
    __metadata("design:type", String)
], DisplayPlaylistScheduleDto.prototype, "validUntilLocalDate", void 0);
//# sourceMappingURL=display-playlist-schedule.dto.js.map