export type DisplayWeatherLocation = {
  city: string;
  state: string;
  cityCode: number;
};

export type CurrentWeather = {
  city: string;
  region: string;
  temperatureC: number;
  condition: string;
  conditionCode: number;
  isDay: boolean;
  observedAt: Date;
  fetchedAt: Date;
};

export type DisplayWeatherResponse = {
  locationKey: string;
  requestedLocation: DisplayWeatherLocation;
  weather: {
    city: string;
    region: string;
    temperatureC: number;
    condition: string;
    conditionCode: number;
    isDay: boolean;
    observedAt: string;
    fetchedAt: string;
  };
  source: "PROVIDER" | "CACHE" | "STALE_CACHE";
  serverTime: string;
};

export function displayWeatherLocationKey(
  location: DisplayWeatherLocation,
): string {
  return `${location.state.trim().toUpperCase()}:${location.cityCode}`;
}
