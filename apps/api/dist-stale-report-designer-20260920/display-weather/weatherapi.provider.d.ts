import { HttpService } from "@nestjs/axios";
import { ConfigService } from "@nestjs/config";
import { ParametersService } from "src/config/parameters/parameters.service";
import type { CurrentWeather, DisplayWeatherLocation } from "./display-weather.types";
export declare class WeatherApiProvider {
    private readonly parameters;
    private readonly http;
    private readonly logger;
    private readonly settings;
    constructor(parameters: ParametersService, http: HttpService, config: ConfigService);
    getCurrent(location: DisplayWeatherLocation): Promise<CurrentWeather>;
    private loadApiKey;
    private parseResponse;
    private text;
}
