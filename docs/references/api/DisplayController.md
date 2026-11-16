# DisplayController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display.controller.ts)

## GET /api/displays/app-release

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getAppRelease` (linha 53).

```ts
@ApiTags("displays")
@Controller("displays")
@Get("app-release")
@UseGuards(DisplayAuthGuard)
@ApiBearerAuth()
getAppRelease(@Req()
    req: {
      display: DisplayPrincipal;
      protocol?: string;
      headers: any;
      get?: any;
    })
```

## GET /api/displays/weather

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getWeather` (linha 72).

```ts
@ApiTags("displays")
@Controller("displays")
@Get("weather")
@UseGuards(DisplayAuthGuard)
@ApiBearerAuth()
getWeather(@Req() req: { display: DisplayPrincipal })
```

## GET /api/displays/configuration

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getConfiguration` (linha 79).

```ts
@ApiTags("displays")
@Controller("displays")
@Get("configuration")
@UseGuards(DisplayAuthGuard)
@ApiBearerAuth()
getConfiguration(@Req() req: { display: DisplayPrincipal })
```

## POST /api/displays/pairing-requests

Iniciar ou renovar a sessão de pareamento da TV

Handler: `initiatePairing` (linha 86).

```ts
@ApiTags("displays")
@Controller("displays")
@Post("pairing-requests")
@UseGuards(DisplayPairingRateLimitGuard)
@ApiOperation({ summary: "Iniciar ou renovar a sessão de pareamento da TV" })
@ApiCreatedResponse({ type: InitiatedDisplayPairingEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiConflictResponse({ type: DisplayPairingErrorEntity })
@ApiResponse({ status: 429, type: DisplayPairingErrorEntity })
@ApiServiceUnavailableResponse({ type: DisplayPairingErrorEntity })
initiatePairing(@Body() dto: InitiateDisplayPairingDto)
```

## GET /api/displays/pairing-status

Consultar pareamento e receber a credencial usando o segredo da sessão

Handler: `pairingStatus` (linha 98).

```ts
@ApiTags("displays")
@Controller("displays")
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
pairingStatus(@Query() query: DisplayPairingStatusQueryDto, @Headers("x-display-pairing-token") pairingToken?: string)
```

## POST /api/displays/heartbeat

Registrar heartbeat e telemetria da TV vinculada

Handler: `heartbeat` (linha 129).

```ts
@ApiTags("displays")
@Controller("displays")
@Post("heartbeat")
@HttpCode(200)
@UseGuards(DisplayAuthGuard)
@ApiBearerAuth()
@ApiOperation({ summary: "Registrar heartbeat e telemetria da TV vinculada" })
@ApiOkResponse({ type: DisplayHeartbeatResultEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
heartbeat(@Req() req: { display: DisplayPrincipal }, @Body() dto: DisplayHeartbeatDto)
```
