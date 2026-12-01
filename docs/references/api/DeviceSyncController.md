# DeviceSyncController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-device/device-sync.controller.ts)

## GET /api/mobile/sync/bootstrap

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `bootstrap` (linha 36).

```ts
@Controller("mobile/sync")
@ApiTags("mobile-device-sync")
@UseGuards(DeviceAuthGuard)
@ApiBearerAuth()
@Get("bootstrap")
bootstrap(@Req() req: any, @Query() query: MobileBootstrapQueryDto)
```

## POST /api/mobile/sync/outbox

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `pushOutbox` (linha 44).

```ts
@Controller("mobile/sync")
@ApiTags("mobile-device-sync")
@UseGuards(DeviceAuthGuard)
@ApiBearerAuth()
@Post("outbox")
@HttpCode(200)
pushOutbox(@Req() req: any, @Body() dto: PushMobileSyncEventsDto)
```

## POST /api/mobile/sync/catalog/pull

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `pullCatalog` (linha 75).

```ts
@Controller("mobile/sync")
@ApiTags("mobile-device-sync")
@UseGuards(DeviceAuthGuard)
@ApiBearerAuth()
@Post("catalog/pull")
@HttpCode(200)
pullCatalog(@Req() req: any, @Body() dto: PullMobileSyncCatalogDto)
```

## POST /api/mobile/sync/breakage/balance

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getBreakageBalance` (linha 97).

```ts
@Controller("mobile/sync")
@ApiTags("mobile-device-sync")
@UseGuards(DeviceAuthGuard)
@ApiBearerAuth()
@Post("breakage/balance")
@HttpCode(200)
getBreakageBalance(@Req() req: any, @Body() dto: StockWriteOffBalanceDto)
```

## POST /api/mobile/sync/loss/balance

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getLossBalance` (linha 103).

```ts
@Controller("mobile/sync")
@ApiTags("mobile-device-sync")
@UseGuards(DeviceAuthGuard)
@ApiBearerAuth()
@Post("loss/balance")
@HttpCode(200)
getLossBalance(@Req() req: any, @Body() dto: StockWriteOffBalanceDto)
```
