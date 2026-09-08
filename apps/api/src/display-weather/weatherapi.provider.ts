import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { ConfigService } from "@nestjs/config";
import { isAxiosError } from "axios";
import { firstValueFrom } from "rxjs";
import { ParametersService } from "src/config/parameters/parameters.service";
import {
  getDisplayWeatherConfig,
  type DisplayWeatherConfig,
} from "./display-weather.config";
import type {
  CurrentWeather,
  DisplayWeatherLocation,
} from "./display-weather.types";

const WEATHER_API_URL = "https://api.weatherapi.com/v1/current.json";
const WEATHER_API_KEY_PARAMETER = "WEATHER_API_KEY";

type WeatherApiResponse = {
  location?: {
    name?: unknown;
    region?: unknown;
  };
  current?: {
    temp_c?: unknown;
    is_day?: unknown;
    last_updated_epoch?: unknown;
    condition?: {
      text?: unknown;
      code?: unknown;
    };
  };
  error?: { code?: unknown };
};

@Injectable()
export class WeatherApiProvider {
  private readonly logger = new Logger(WeatherApiProvider.name);
  private readonly settings: DisplayWeatherConfig;

  constructor(
    private readonly parameters: ParametersService,
    private readonly http: HttpService,
    config: ConfigService,
  ) {
    this.settings = getDisplayWeatherConfig(config);
  }

  async getCurrent(location: DisplayWeatherLocation): Promise<CurrentWeather> {
    const key = await this.loadApiKey();
    this.logger.log(
      `Consulta externa WeatherAPI (localização=${location.state}:${location.cityCode}).`,
    );
    let response;
    try {
      response = await firstValueFrom(
        this.http.get<WeatherApiResponse>(WEATHER_API_URL, {
          params: {
            key,
            q: `${location.city}, ${location.state}, Brazil`,
            lang: "pt",
            aqi: "no",
          },
          timeout: this.settings.requestTimeoutMs,
          maxRedirects: 0,
          validateStatus: () => true,
        }),
      );
    } catch (error) {
      if (isAxiosError(error) && error.code === "ECONNABORTED") {
        throw new GatewayTimeoutException({
          code: "weather_provider_timeout",
          message: "Previsão do tempo temporariamente indisponível.",
        });
      }
      throw new ServiceUnavailableException({
        code: "weather_provider_unavailable",
        message: "Previsão do tempo temporariamente indisponível.",
      });
    }

    const providerErrorCode = Number(response.data?.error?.code);
    if (providerErrorCode === 2007 || response.status === 429) {
      throw new ServiceUnavailableException({
        code: "weather_provider_rate_limited",
        message: "Previsão do tempo temporariamente indisponível.",
      });
    }
    if (
      response.status === 401 ||
      response.status === 403 ||
      [1002, 2006].includes(providerErrorCode)
    ) {
      throw new ServiceUnavailableException({
        code: "weather_api_key_invalid",
        message: "Previsão do tempo não configurada.",
      });
    }
    if (response.status === 400 || providerErrorCode === 1006) {
      throw new BadGatewayException({
        code: "weather_location_not_found",
        message: "Localização meteorológica não encontrada.",
      });
    }
    if (response.status < 200 || response.status >= 300) {
      throw new BadGatewayException({
        code: "weather_provider_request_failed",
        message: "Previsão do tempo temporariamente indisponível.",
      });
    }

    return this.parseResponse(response.data);
  }

  private async loadApiKey(): Promise<string> {
    try {
      const parameter = await this.parameters.getRawEffectiveByCode<string>(
        WEATHER_API_KEY_PARAMETER,
      );
      const key = String(parameter.value ?? "").trim();
      if (key && key !== "**preencher**" && key !== "********") return key;
    } catch {
      // Traduz qualquer ausência de definição/valor para o erro de domínio abaixo.
    }
    throw new ServiceUnavailableException({
      code: "weather_api_key_missing",
      message: "Previsão do tempo não configurada.",
    });
  }

  private parseResponse(data: WeatherApiResponse): CurrentWeather {
    const city = this.text(data.location?.name);
    const region = this.text(data.location?.region);
    const condition = this.text(data.current?.condition?.text);
    const temperatureC = Number(data.current?.temp_c);
    const conditionCode = Number(data.current?.condition?.code);
    const isDayValue = Number(data.current?.is_day);
    const observedEpoch = Number(data.current?.last_updated_epoch);

    if (
      !city ||
      !region ||
      !condition ||
      !Number.isFinite(temperatureC) ||
      !Number.isInteger(conditionCode) ||
      ![0, 1].includes(isDayValue) ||
      !Number.isSafeInteger(observedEpoch) ||
      observedEpoch <= 0
    ) {
      throw new BadGatewayException({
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

  private text(value: unknown): string | null {
    return typeof value === "string" && value.trim() ? value.trim() : null;
  }
}
