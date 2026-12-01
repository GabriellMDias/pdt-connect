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
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiGatewayTimeoutResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import { DisplayAuthGuard } from "./display-auth.guard";
import { DisplayPrincipal } from "./display-auth.types";
import { DisplayPairingRateLimitGuard } from "./display-pairing-rate-limit.guard";
import { DisplayService } from "./display.service";
import { DisplayPairingStatusQueryDto } from "./dto/display-pairing-status.query.dto";
import { DisplayHeartbeatDto } from "./dto/display-heartbeat.dto";
import { InitiateDisplayPairingDto } from "./dto/initiate-display-pairing.dto";
import { DisplayWeatherService } from "src/display-weather/display-weather.service";
import { DisplayWeatherResponseEntity } from "src/display-weather/display-weather.entity";
import { MobileUpdatesService } from "src/mobile-updates/mobile-updates.service";
import { DisplayDeviceReleaseEntity, DisplayReleaseErrorEntity } from "src/mobile-updates/display-release-contract";
import {
  DisplayHeartbeatResultEntity,
  DisplayPairingErrorEntity,
  InitiatedDisplayPairingEntity,
  LinkedDisplayPairingEntity,
  PendingDisplayPairingEntity,
} from "./entities/display-pairing.entity";
import { DisplayConfigurationResponseEntity } from "./entities/display-configuration.entity";

@ApiTags("displays")
@Controller("displays")
export class DisplayController {
  constructor(
    private readonly displayService: DisplayService,
    private readonly displayWeatherService: DisplayWeatherService,
    private readonly mobileUpdatesService: MobileUpdatesService,
  ) {}

  @Get("app-release")
  @ApiOperation({ summary: "Consultar a atualização disponível para a TV autenticada" })
  @ApiOkResponse({ type: DisplayDeviceReleaseEntity })
  @ApiUnauthorizedResponse({ type: DisplayReleaseErrorEntity })
  @ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
  @UseGuards(DisplayAuthGuard)
  @ApiBearerAuth()
  async getAppRelease(
    @Req()
    req: {
      display: DisplayPrincipal;
      protocol?: string;
      headers: any;
      get?: any;
    },
  ) {
    const release =
      await this.mobileUpdatesService.getLatestDisplayAndroidReleaseMetadata(
        req,
      );
    return { ...release, serverTime: new Date().toISOString() };
  }

  @Get("weather")
  @ApiOperation({
    summary: "Consultar o clima atual da localização da TV autenticada",
    description: "A localização vem do Display vinculado. A resposta indica se a observação veio do provedor, do cache ou do cache de contingência.",
  })
  @ApiOkResponse({ type: DisplayWeatherResponseEntity })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity, description: "Display sem cidade e UF configuradas." })
  @ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
  @ApiBadGatewayResponse({ type: DisplayPairingErrorEntity, description: "Localização recusada ou resposta inválida ou inesperada do provedor." })
  @ApiServiceUnavailableResponse({ type: DisplayPairingErrorEntity, description: "Chave ausente ou inválida, limite de consultas ou falha de comunicação." })
  @ApiGatewayTimeoutResponse({ type: DisplayPairingErrorEntity, description: "O provedor excedeu o prazo da consulta." })
  @UseGuards(DisplayAuthGuard)
  @ApiBearerAuth()
  getWeather(@Req() req: { display: DisplayPrincipal }) {
    return this.displayWeatherService.getForDisplay(req.display);
  }

  @Get("configuration")
  @UseGuards(DisplayAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Consultar a configuração do Display lógico vinculado à TV",
  })
  @ApiOkResponse({ type: DisplayConfigurationResponseEntity })
  @ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
  getConfiguration(@Req() req: { display: DisplayPrincipal }) {
    return this.displayService.getDeviceConfiguration(req.display);
  }

  @Post("pairing-requests")
  @UseGuards(DisplayPairingRateLimitGuard)
  @ApiOperation({ summary: "Iniciar ou renovar a sessão de pareamento da TV" })
  @ApiCreatedResponse({ type: InitiatedDisplayPairingEntity })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @ApiConflictResponse({ type: DisplayPairingErrorEntity })
  @ApiResponse({ status: 429, type: DisplayPairingErrorEntity })
  @ApiServiceUnavailableResponse({ type: DisplayPairingErrorEntity })
  initiatePairing(@Body() dto: InitiateDisplayPairingDto) {
    return this.displayService.initiatePairing(dto);
  }

  @Get("pairing-status")
  @ApiOperation({
    summary:
      "Consultar pareamento e receber a credencial usando o segredo da sessão",
  })
  @ApiExtraModels(PendingDisplayPairingEntity, LinkedDisplayPairingEntity)
  @ApiOkResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(PendingDisplayPairingEntity) },
        { $ref: getSchemaPath(LinkedDisplayPairingEntity) },
      ],
    },
  })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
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
  @ApiOperation({ summary: "Registrar heartbeat e telemetria da TV vinculada" })
  @ApiOkResponse({ type: DisplayHeartbeatResultEntity })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
  heartbeat(
    @Req() req: { display: DisplayPrincipal },
    @Body() dto: DisplayHeartbeatDto,
  ) {
    return this.displayService.heartbeat(req.display, dto);
  }
}
