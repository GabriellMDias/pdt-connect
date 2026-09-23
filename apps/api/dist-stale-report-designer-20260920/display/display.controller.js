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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisplayController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const display_auth_guard_1 = require("./display-auth.guard");
const display_pairing_rate_limit_guard_1 = require("./display-pairing-rate-limit.guard");
const display_service_1 = require("./display.service");
const display_pairing_status_query_dto_1 = require("./dto/display-pairing-status.query.dto");
const display_heartbeat_dto_1 = require("./dto/display-heartbeat.dto");
const initiate_display_pairing_dto_1 = require("./dto/initiate-display-pairing.dto");
const display_weather_service_1 = require("../display-weather/display-weather.service");
const mobile_updates_service_1 = require("../mobile-updates/mobile-updates.service");
let DisplayController = class DisplayController {
    constructor(displayService, displayWeatherService, mobileUpdatesService) {
        this.displayService = displayService;
        this.displayWeatherService = displayWeatherService;
        this.mobileUpdatesService = mobileUpdatesService;
    }
    async getAppRelease(req) {
        const release = await this.mobileUpdatesService.getLatestDisplayAndroidReleaseMetadata(req);
        return { ...release, serverTime: new Date().toISOString() };
    }
    getWeather(req) {
        return this.displayWeatherService.getForDisplay(req.display);
    }
    getConfiguration(req) {
        return this.displayService.getDeviceConfiguration(req.display);
    }
    initiatePairing(dto) {
        return this.displayService.initiatePairing(dto);
    }
    pairingStatus(query, pairingToken) {
        return this.displayService.getPairingStatus(query.deviceIdentifier, pairingToken);
    }
    heartbeat(req, dto) {
        return this.displayService.heartbeat(req.display, dto);
    }
};
exports.DisplayController = DisplayController;
__decorate([
    (0, common_1.Get)("app-release"),
    (0, common_1.UseGuards)(display_auth_guard_1.DisplayAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DisplayController.prototype, "getAppRelease", null);
__decorate([
    (0, common_1.Get)("weather"),
    (0, common_1.UseGuards)(display_auth_guard_1.DisplayAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DisplayController.prototype, "getWeather", null);
__decorate([
    (0, common_1.Get)("configuration"),
    (0, common_1.UseGuards)(display_auth_guard_1.DisplayAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DisplayController.prototype, "getConfiguration", null);
__decorate([
    (0, common_1.Post)("pairing-requests"),
    (0, common_1.UseGuards)(display_pairing_rate_limit_guard_1.DisplayPairingRateLimitGuard),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [initiate_display_pairing_dto_1.InitiateDisplayPairingDto]),
    __metadata("design:returntype", void 0)
], DisplayController.prototype, "initiatePairing", null);
__decorate([
    (0, common_1.Get)("pairing-status"),
    (0, swagger_1.ApiHeader)({
        name: "X-Display-Pairing-Token",
        required: true,
        description: "Segredo longo retornado ao Display ao iniciar o vinculo.",
    }),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, common_1.Headers)("x-display-pairing-token")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [display_pairing_status_query_dto_1.DisplayPairingStatusQueryDto, String]),
    __metadata("design:returntype", void 0)
], DisplayController.prototype, "pairingStatus", null);
__decorate([
    (0, common_1.Post)("heartbeat"),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(display_auth_guard_1.DisplayAuthGuard),
    (0, swagger_1.ApiBearerAuth)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, display_heartbeat_dto_1.DisplayHeartbeatDto]),
    __metadata("design:returntype", void 0)
], DisplayController.prototype, "heartbeat", null);
exports.DisplayController = DisplayController = __decorate([
    (0, swagger_1.ApiTags)("displays"),
    (0, common_1.Controller)("displays"),
    __metadata("design:paramtypes", [display_service_1.DisplayService,
        display_weather_service_1.DisplayWeatherService,
        mobile_updates_service_1.MobileUpdatesService])
], DisplayController);
//# sourceMappingURL=display.controller.js.map