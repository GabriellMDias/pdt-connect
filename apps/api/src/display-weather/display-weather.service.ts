import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "src/db/prisma/prisma.service";
import type { DisplayPrincipal } from "src/display/display-auth.types";
import {
  getDisplayWeatherConfig,
  type DisplayWeatherConfig,
} from "./display-weather.config";
import {
  displayWeatherLocationKey,
  type CurrentWeather,
  type DisplayWeatherLocation,
  type DisplayWeatherResponse,
} from "./display-weather.types";
import { WeatherApiProvider } from "./weatherapi.provider";

type CacheEntry = {
  weather: CurrentWeather;
};

@Injectable()
export class DisplayWeatherService {
  private readonly settings: DisplayWeatherConfig;
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inFlight = new Map<string, Promise<CurrentWeather>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: WeatherApiProvider,
    config: ConfigService,
  ) {
    this.settings = getDisplayWeatherConfig(config);
  }

  async getForDisplay(
    principal: DisplayPrincipal,
  ): Promise<DisplayWeatherResponse> {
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
      throw new UnauthorizedException({
        code: "display_credential_invalid",
        message: "Credencial do Display inválida.",
      });
    }
    if (
      !display.locationState ||
      !display.locationCityCode ||
      !display.locationCityName?.trim()
    ) {
      throw new BadRequestException({
        code: "display_weather_location_missing",
        message:
          "Configure a cidade e o estado do Display para exibir o clima.",
      });
    }

    const location: DisplayWeatherLocation = {
      city: display.locationCityName.trim(),
      state: display.locationState,
      cityCode: display.locationCityCode,
    };
    return this.getForLocation(location);
  }

  async getForLocation(
    location: DisplayWeatherLocation,
  ): Promise<DisplayWeatherResponse> {
    const now = Date.now();
    const locationKey = displayWeatherLocationKey(location);
    const cached = this.cache.get(locationKey);
    if (
      cached &&
      now - cached.weather.fetchedAt.getTime() <= this.settings.cacheTtlMs
    ) {
      return this.response(locationKey, location, cached.weather, "CACHE");
    }

    try {
      const weather = await this.refresh(locationKey, location);
      return this.response(locationKey, location, weather, "PROVIDER");
    } catch (error) {
      if (
        cached &&
        now - cached.weather.fetchedAt.getTime() <=
          this.settings.staleFallbackMs
      ) {
        return this.response(
          locationKey,
          location,
          cached.weather,
          "STALE_CACHE",
        );
      }
      throw error;
    }
  }

  private refresh(
    locationKey: string,
    location: DisplayWeatherLocation,
  ): Promise<CurrentWeather> {
    const pending = this.inFlight.get(locationKey);
    if (pending) return pending;

    const request = this.provider.getCurrent(location).then((weather) => {
      this.cache.set(locationKey, { weather });
      return weather;
    });
    this.inFlight.set(locationKey, request);
    void request
      .finally(() => this.inFlight.delete(locationKey))
      .catch(() => {
        // O consumidor original recebe a falha; este ramo evita rejeição órfã.
      });
    return request;
  }

  private response(
    locationKey: string,
    requestedLocation: DisplayWeatherLocation,
    weather: CurrentWeather,
    source: DisplayWeatherResponse["source"],
  ): DisplayWeatherResponse {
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
}
