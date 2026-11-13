# MobileUpdatesPublicController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-updates/mobile-updates-public.controller.ts)

## GET /api/mobile-updates/android/latest

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getLatestAndroidRelease` (linha 15).

```ts
@ApiTags("mobile-updates-public")
@Controller("mobile-updates/android")
@Get("latest")
@ApiOkResponse({ type: Object })
getLatestAndroidRelease(@Req() req: any)
```

## GET /api/mobile-updates/android/latest/download

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `downloadLatestAndroidRelease` (linha 21).

```ts
@ApiTags("mobile-updates-public")
@Controller("mobile-updates/android")
@Get("latest/download")
downloadLatestAndroidRelease(@Res() res: Response)
```
