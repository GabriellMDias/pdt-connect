import { ApiProperty } from "@nestjs/swagger";
import type {
  DisplayWeatherLocation,
  DisplayWeatherResponse,
} from "./display-weather.types";

class DisplayWeatherLocationEntity implements DisplayWeatherLocation {
  @ApiProperty()
  city!: string;

  @ApiProperty({ example: "SP" })
  state!: string;

  @ApiProperty({ type: "integer", description: "Código IBGE do município." })
  cityCode!: number;
}

class DisplayWeatherObservationEntity {
  @ApiProperty()
  city!: string;

  @ApiProperty()
  region!: string;

  @ApiProperty({ type: Number, description: "Temperatura em graus Celsius." })
  temperatureC!: number;

  @ApiProperty()
  condition!: string;

  @ApiProperty({ type: "integer" })
  conditionCode!: number;

  @ApiProperty()
  isDay!: boolean;

  @ApiProperty({ format: "date-time", description: "Instante da observação no provedor." })
  observedAt!: string;

  @ApiProperty({ format: "date-time", description: "Instante em que a API obteve a observação." })
  fetchedAt!: string;
}

export class DisplayWeatherResponseEntity implements DisplayWeatherResponse {
  @ApiProperty({ example: "SP:3550308", description: "UF e código IBGE usados como chave do cache." })
  locationKey!: string;

  @ApiProperty({ type: DisplayWeatherLocationEntity })
  requestedLocation!: DisplayWeatherLocationEntity;

  @ApiProperty({ type: DisplayWeatherObservationEntity })
  weather!: DisplayWeatherObservationEntity;

  @ApiProperty({ enum: ["PROVIDER", "CACHE", "STALE_CACHE"] })
  source!: DisplayWeatherResponse["source"];

  @ApiProperty({ format: "date-time" })
  serverTime!: string;
}
