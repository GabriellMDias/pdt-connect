import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiTags } from "@nestjs/swagger";
import { DisplayAuthGuard } from "./display-auth.guard";
import { DisplayPrincipal } from "./display-auth.types";
import { DisplayPairingRateLimitGuard } from "./display-pairing-rate-limit.guard";
import { DisplayService } from "./display.service";
import { DisplayPairingStatusQueryDto } from "./dto/display-pairing-status.query.dto";
import { DisplayHeartbeatDto } from "./dto/display-heartbeat.dto";
import { InitiateDisplayPairingDto } from "./dto/initiate-display-pairing.dto";
import { DisplayWeatherService } from "src/display-weather/display-weather.service";
import { MobileUpdatesService } from "src/mobile-updates/mobile-updates.service";

@ApiTags("displays")
@Controller("displays")
export class DisplayController {
  constructor(
    private readonly displayService: DisplayService,
    private readonly displayWeatherService: DisplayWeatherService,
    private readonly mobileUpdatesService: MobileUpdatesService,
  ) {}

  @Get("app-release")
  @UseGuards(DisplayAuthGuard)
  @ApiBearerAuth()
  async getAppRelease(
    @Req() req: { display: DisplayPrincipal; protocol?: string; headers: any; get?: any },
  ) {
    const release =
      await this.mobileUpdatesService.getLatestDisplayAndroidReleaseMetadata(
        req,
      );
    return { ...release, serverTime: new Date().toISOString() };
  }

  @Get("weather")
  @UseGuards(DisplayAuthGuard)
  @ApiBearerAuth()
  getWeather(@Req() req: { display: DisplayPrincipal }) {
    return this.displayWeatherService.getForDisplay(req.display);
  }

  @Get("configuration")
  @UseGuards(DisplayAuthGuard)
  @ApiBearerAuth()
  getConfiguration(@Req() req: { display: DisplayPrincipal }) {
    return this.displayService.getDeviceConfiguration(req.display);
  }

  @Post("pairing-requests")
  @UseGuards(DisplayPairingRateLimitGuard)
  initiatePairing(@Body() dto: InitiateDisplayPairingDto) {
    return this.displayService.initiatePairing(dto);
  }

  @Get("pairing-status")
  @ApiHeader({
    name: "X-Display-Pairing-Token",
    required: true,
    description: "Segredo longo retornado ao Display ao iniciar o vinculo.",
  })
  pairingStatus(
    @Query() query: DisplayPairingStatusQueryDto,
    @Headers("x-display-pairing-token") pairingToken?: string,
  ) {
    return this.displayService.getPairingStatus(
      query.deviceIdentifier,
      pairingToken,
    );
  }

  @Post("heartbeat")
  @HttpCode(200)
  @UseGuards(DisplayAuthGuard)
  @ApiBearerAuth()
  heartbeat(
    @Req() req: { display: DisplayPrincipal },
    @Body() dto: DisplayHeartbeatDto,
  ) {
    return this.displayService.heartbeat(req.display, dto);
  }
}
