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
exports.DisplayWeatherService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const prisma_service_1 = require("../db/prisma/prisma.service");
const display_weather_config_1 = require("./display-weather.config");
const display_weather_types_1 = require("./display-weather.types");
const weatherapi_provider_1 = require("./weatherapi.provider");
let DisplayWeatherService = class DisplayWeatherService {
    constructor(prisma, provider, config) {
        this.prisma = prisma;
        this.provider = provider;
        this.cache = new Map();
        this.inFlight = new Map();
        this.settings = (0, display_weather_config_1.getDisplayWeatherConfig)(config);
    }
    async getForDisplay(principal) {
        const display = await this.prisma.display.findFirst({
            where: {
                id: principal.displayId,
                device: {
                    is: {
                        id: principal.deviceId,
                        status: "LINKED",
                        credentialVersion: principal.credentialVersion,
                    },
                },
            },
            select: {
                locationState: true,
                locationCityCode: true,
                locationCityName: true,
            },
        });
        if (!display) {
            throw new common_1.UnauthorizedException({
                code: "display_credential_invalid",
                message: "Credencial do Display inválida.",
            });
        }
        if (!display.locationState ||
            !display.locationCityCode ||
            !display.locationCityName?.trim()) {
            throw new common_1.BadRequestException({
                code: "display_weather_location_missing",
                message: "Configure a cidade e o estado do Display para exibir o clima.",
            });
        }
        const location = {
            city: display.locationCityName.trim(),
            state: display.locationState,
            cityCode: display.locationCityCode,
        };
        return this.getForLocation(location);
    }
    async getForLocation(location) {
        const now = Date.now();
        const locationKey = (0, display_weather_types_1.displayWeatherLocationKey)(location);
        const cached = this.cache.get(locationKey);
        if (cached &&
            now - cached.weather.fetchedAt.getTime() <= this.settings.cacheTtlMs) {
            return this.response(locationKey, location, cached.weather, "CACHE");
        }
        try {
            const weather = await this.refresh(locationKey, location);
            return this.response(locationKey, location, weather, "PROVIDER");
        }
        catch (error) {
            if (cached &&
                now - cached.weather.fetchedAt.getTime() <=
                    this.settings.staleFallbackMs) {
                return this.response(locationKey, location, cached.weather, "STALE_CACHE");
            }
            throw error;
        }
    }
    refresh(locationKey, location) {
        const pending = this.inFlight.get(locationKey);
        if (pending)
            return pending;
        const request = this.provider.getCurrent(location).then((weather) => {
            this.cache.set(locationKey, { weather });
            return weather;
        });
        this.inFlight.set(locationKey, request);
        void request
            .finally(() => this.inFlight.delete(locationKey))
            .catch(() => {
        });
        return request;
    }
    response(locationKey, requestedLocation, weather, source) {
        return {
            locationKey,
            requestedLocation,
            weather: {
                city: weather.city,
                region: weather.region,
                temperatureC: weather.temperatureC,
                condition: weather.condition,
                conditionCode: weather.conditionCode,
                isDay: weather.isDay,
                observedAt: weather.observedAt.toISOString(),
                fetchedAt: weather.fetchedAt.toISOString(),
            },
            source,
            serverTime: new Date().toISOString(),
        };
    }
};
exports.DisplayWeatherService = DisplayWeatherService;
exports.DisplayWeatherService = DisplayWeatherService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        weatherapi_provider_1.WeatherApiProvider,
        config_1.ConfigService])
], DisplayWeatherService);
//# sourceMappingURL=display-weather.service.js.map