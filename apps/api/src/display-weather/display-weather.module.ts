import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";
import { ParametersModule } from "src/config/parameters/parameters.module";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { DisplayWeatherService } from "./display-weather.service";
import { WeatherApiProvider } from "./weatherapi.provider";

@Module({
  imports: [PrismaModule, ParametersModule, HttpModule],
  providers: [WeatherApiProvider, DisplayWeatherService],
  exports: [DisplayWeatherService],
})
export class DisplayWeatherModule {}
