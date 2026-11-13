# DisplayController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display.controller.ts)

## GET /api/displays/app-release

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getAppRelease` (linha 32).

```ts
@ApiTags("displays")
@Controller("displays")
@Get("app-release")
@UseGuards(DisplayAuthGuard)
@ApiBearerAuth()
getAppRelease(@Req() req: { display: DisplayPrincipal; protocol?: string; headers: any; get?: any })
```

## GET /api/displays/weather

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getWeather` (linha 45).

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

Handler: `getConfiguration` (linha 52).

```ts
@ApiTags("displays")
@Controller("displays")
@Get("configuration")
@UseGuards(DisplayAuthGuard)
@ApiBearerAuth()
getConfiguration(@Req() req: { display: DisplayPrincipal })
```

## POST /api/displays/pairing-requests

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `initiatePairing` (linha 59).

```ts
@ApiTags("displays")
@Controller("displays")
@Post("pairing-requests")
@UseGuards(DisplayPairingRateLimitGuard)
initiatePairing(@Body() dto: InitiateDisplayPairingDto)
```

## GET /api/displays/pairing-status

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `pairingStatus` (linha 65).

```ts
@ApiTags("displays")
@Controller("displays")
@Get("pairing-status")
@ApiHeader({
    name: "X-Display-Pairing-Token",
    required: true,
    description: "Segredo longo retornado ao Display ao iniciar o vinculo.",
  })
pairingStatus(@Query() query: DisplayPairingStatusQueryDto, @Headers("x-display-pairing-token") pairingToken?: string)
```

## POST /api/displays/heartbeat

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `heartbeat` (linha 81).

```ts
@ApiTags("displays")
@Controller("displays")
@Post("heartbeat")
@HttpCode(200)
@UseGuards(DisplayAuthGuard)
@ApiBearerAuth()
heartbeat(@Req() req: { display: DisplayPrincipal }, @Body() dto: DisplayHeartbeatDto)
```
