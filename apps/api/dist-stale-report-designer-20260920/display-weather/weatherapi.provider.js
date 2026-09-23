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
var WeatherApiProvider_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.WeatherApiProvider = void 0;
const common_1 = require("@nestjs/common");
const axios_1 = require("@nestjs/axios");
const config_1 = require("@nestjs/config");
const axios_2 = require("axios");
const rxjs_1 = require("rxjs");
const parameters_service_1 = require("../config/parameters/parameters.service");
const display_weather_config_1 = require("./display-weather.config");
const WEATHER_API_URL = "https://api.weatherapi.com/v1/current.json";
const WEATHER_API_KEY_PARAMETER = "WEATHER_API_KEY";
let WeatherApiProvider = WeatherApiProvider_1 = class WeatherApiProvider {
    constructor(parameters, http, config) {
        this.parameters = parameters;
        this.http = http;
        this.logger = new common_1.Logger(WeatherApiProvider_1.name);
        this.settings = (0, display_weather_config_1.getDisplayWeatherConfig)(config);
    }
    async getCurrent(location) {
        const key = await this.loadApiKey();
        this.logger.log(`Consulta externa WeatherAPI (localização=${location.state}:${location.cityCode}).`);
        let response;
        try {
            response = await (0, rxjs_1.firstValueFrom)(this.http.get(WEATHER_API_URL, {
                params: {
                    key,
                    q: `${location.city}, ${location.state}, Brazil`,
                    lang: "pt",
                    aqi: "no",
                },
                timeout: this.settings.requestTimeoutMs,
                maxRedirects: 0,
                validateStatus: () => true,
            }));
        }
        catch (error) {
            if ((0, axios_2.isAxiosError)(error) && error.code === "ECONNABORTED") {
                throw new common_1.GatewayTimeoutException({
                    code: "weather_provider_timeout",
                    message: "Previsão do tempo temporariamente indisponível.",
                });
            }
            throw new common_1.ServiceUnavailableException({
                code: "weather_provider_unavailable",
                message: "Previsão do tempo temporariamente indisponível.",
            });
        }
        const providerErrorCode = Number(response.data?.error?.code);
        if (providerErrorCode === 2007 || response.status === 429) {
            throw new common_1.ServiceUnavailableException({
                code: "weather_provider_rate_limited",
                message: "Previsão do tempo temporariamente indisponível.",
            });
        }
        if (response.status === 401 ||
            response.status === 403 ||
            [1002, 2006].includes(providerErrorCode)) {
            throw new common_1.ServiceUnavailableException({
                code: "weather_api_key_invalid",
                message: "Previsão do tempo não configurada.",
            });
        }
        if (response.status === 400 || providerErrorCode === 1006) {
            throw new common_1.BadGatewayException({
                code: "weather_location_not_found",
                message: "Localização meteorológica não encontrada.",
            });
        }
        if (response.status < 200 || response.status >= 300) {
            throw new common_1.BadGatewayException({
                code: "weather_provider_request_failed",
                message: "Previsão do tempo temporariamente indisponível.",
            });
        }
        return this.parseResponse(response.data);
    }
    async loadApiKey() {
        try {
            const parameter = await this.parameters.getRawEffectiveByCode(WEATHER_API_KEY_PARAMETER);
            const key = String(parameter.value ?? "").trim();
            if (key && key !== "**preencher**" && key !== "********")
                return key;
        }
        catch {
        }
        throw new common_1.ServiceUnavailableException({
            code: "weather_api_key_missing",
            message: "Previsão do tempo não configurada.",
        });
    }
    parseResponse(data) {
        const city = this.text(data.location?.name);
        const region = this.text(data.location?.region);
        const condition = this.text(data.current?.condition?.text);
        const temperatureC = Number(data.current?.temp_c);
        const conditionCode = Number(data.current?.condition?.code);
        const isDayValue = Number(data.current?.is_day);
        const observedEpoch = Number(data.current?.last_updated_epoch);
        if (!city ||
            !region ||
            !condition ||
            !Number.isFinite(temperatureC) ||
            !Number.isInteger(conditionCode) ||
            ![0, 1].includes(isDayValue) ||
            !Number.isSafeInteger(observedEpoch) ||
            observedEpoch <= 0) {
            throw new common_1.BadGatewayException({
                code: "weather_provider_invalid_response",
                message: "Previsão do tempo temporariamente indisponível.",
            });
        }
        return {
            city,
            region,
            temperatureC,
            condition,
            conditionCode,
            isDay: isDayValue === 1,
            observedAt: new Date(observedEpoch * 1_000),
            fetchedAt: new Date(),
        };
    }
    text(value) {
        return typeof value === "string" && value.trim() ? value.trim() : null;
    }
};
exports.WeatherApiProvider = WeatherApiProvider;
exports.WeatherApiProvider = WeatherApiProvider = WeatherApiProvider_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [parameters_service_1.ParametersService,
        axios_1.HttpService,
        config_1.ConfigService])
], WeatherApiProvider);
//# sourceMappingURL=weatherapi.provider.js.map