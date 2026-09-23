"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisplayModule = void 0;
const common_1 = require("@nestjs/common");
const prisma_module_1 = require("../db/prisma/prisma.module");
const display_media_module_1 = require("../display-media/display-media.module");
const display_weather_module_1 = require("../display-weather/display-weather.module");
const display_admin_controller_1 = require("./display-admin.controller");
const display_auth_guard_1 = require("./display-auth.guard");
const display_controller_1 = require("./display.controller");
const display_pairing_rate_limit_guard_1 = require("./display-pairing-rate-limit.guard");
const display_service_1 = require("./display.service");
const display_playlist_controller_1 = require("./display-playlist.controller");
const display_playlist_service_1 = require("./display-playlist.service");
const display_content_controller_1 = require("./display-content.controller");
const display_content_service_1 = require("./display-content.service");
const display_product_listing_controller_1 = require("./display-product-listing.controller");
const display_product_listing_service_1 = require("./display-product-listing.service");
const display_product_listing_module_1 = require("../display-product-listing/display-product-listing.module");
const mobile_updates_module_1 = require("../mobile-updates/mobile-updates.module");
let DisplayModule = class DisplayModule {
};
exports.DisplayModule = DisplayModule;
exports.DisplayModule = DisplayModule = __decorate([
    (0, common_1.Module)({
        imports: [
            prisma_module_1.PrismaModule,
            display_media_module_1.DisplayMediaModule,
            display_weather_module_1.DisplayWeatherModule,
            display_product_listing_module_1.DisplayProductListingModule,
            mobile_updates_module_1.MobileUpdatesModule,
        ],
        controllers: [
            display_controller_1.DisplayController,
            display_admin_controller_1.DisplayAdminController,
            display_playlist_controller_1.DisplayPlaylistController,
            display_product_listing_controller_1.DisplayProductListingAssignmentController,
            display_content_controller_1.DisplayContentController,
        ],
        providers: [
            display_service_1.DisplayService,
            display_playlist_service_1.DisplayPlaylistService,
            display_product_listing_service_1.DisplayProductListingAssignmentService,
            display_auth_guard_1.DisplayAuthGuard,
            display_pairing_rate_limit_guard_1.DisplayPairingRateLimitGuard,
            display_content_service_1.DisplayContentService,
        ],
        exports: [display_service_1.DisplayService],
    })
], DisplayModule);
//# sourceMappingURL=display.module.js.map