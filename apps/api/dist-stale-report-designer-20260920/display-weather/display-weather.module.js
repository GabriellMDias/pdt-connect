"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisplayWeatherModule = void 0;
const axios_1 = require("@nestjs/axios");
const common_1 = require("@nestjs/common");
const parameters_module_1 = require("../config/parameters/parameters.module");
const prisma_module_1 = require("../db/prisma/prisma.module");
const display_weather_service_1 = require("./display-weather.service");
const weatherapi_provider_1 = require("./weatherapi.provider");
let DisplayWeatherModule = class DisplayWeatherModule {
};
exports.DisplayWeatherModule = DisplayWeatherModule;
exports.DisplayWeatherModule = DisplayWeatherModule = __decorate([
    (0, common_1.Module)({
        imports: [prisma_module_1.PrismaModule, parameters_module_1.ParametersModule, axios_1.HttpModule],
        providers: [weatherapi_provider_1.WeatherApiProvider, display_weather_service_1.DisplayWeatherService],
        exports: [display_weather_service_1.DisplayWeatherService],
    })
], DisplayWeatherModule);
//# sourceMappingURL=display-weather.module.js.map