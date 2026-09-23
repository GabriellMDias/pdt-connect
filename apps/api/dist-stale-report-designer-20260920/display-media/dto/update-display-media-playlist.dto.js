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
exports.UpdateDisplayMediaPlaylistDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const display_media_config_1 = require("../display-media.config");
class UpdateDisplayMediaPlaylistDto {
}
exports.UpdateDisplayMediaPlaylistDto = UpdateDisplayMediaPlaylistDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: "Ofertas do fim de semana" }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => (typeof value === "string" ? value.trim() : value)),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(160),
    __metadata("design:type", String)
], UpdateDisplayMediaPlaylistDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        minimum: 1,
        maximum: display_media_config_1.DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS,
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(display_media_config_1.DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS),
    __metadata("design:type", Number)
], UpdateDisplayMediaPlaylistDto.prototype, "defaultDisplaySeconds", void 0);
//# sourceMappingURL=update-display-media-playlist.dto.js.map