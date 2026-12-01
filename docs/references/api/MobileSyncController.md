# MobileSyncController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-sync/mobile-sync.controller.ts)

## POST /api/mobile-sync/events/push

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `pushEvents` (linha 28).

```ts
@Controller('mobile-sync')
@ApiTags('mobile-sync')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Post('events/push')
@HttpCode(200)
@ApiOkResponse({ type: MobileSyncPushResponseEntity })
@ApiBadRequestResponse({ description: 'Payload invalido.' })
pushEvents(@Req() req: any, @Body() dto: PushMobileSyncEventsDto)
```

## POST /api/mobile-sync/catalog/pull

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `pullCatalog` (linha 57).

```ts
@Controller('mobile-sync')
@ApiTags('mobile-sync')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Post('catalog/pull')
@HttpCode(200)
@ApiOkResponse({ type: MobileSyncCatalogPullResponseEntity })
@ApiBadRequestResponse({ description: 'Payload invalido.' })
pullCatalog(@Req() req: any, @Body() dto: PullMobileSyncCatalogDto)
```
