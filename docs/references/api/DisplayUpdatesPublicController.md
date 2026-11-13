# DisplayUpdatesPublicController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-updates/display-updates-public.controller.ts)

## GET /api/display-updates/android/latest

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `latest` (linha 15).

```ts
@ApiTags("display-updates-public")
@Controller("display-updates/android")
@Get("latest")
@ApiOkResponse({ type: Object })
latest(@Req() req: any)
```

## GET /api/display-updates/android/latest/download

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `downloadLatest` (linha 21).

```ts
@ApiTags("display-updates-public")
@Controller("display-updates/android")
@Get("latest/download")
downloadLatest(@Res() res: Response)
```

## GET /api/display-updates/android/public/releases/:id/download

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `downloadPublished` (linha 28).

```ts
@ApiTags("display-updates-public")
@Controller("display-updates/android")
@Get("public/releases/:id/download")
downloadPublished(@Param("id", ParseIntPipe) id: number, @Res() res: Response)
```
