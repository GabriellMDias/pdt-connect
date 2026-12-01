# DisplayUpdatesPublicController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-updates/display-updates-public.controller.ts)

## GET /api/display-updates/android/latest

Consultar a release publicada com maior build do Display

Handler: `latest` (linha 30).

```ts
@ApiTags("display-updates-public")
@Controller("display-updates/android")
@Get("latest")
@ApiOperation({ summary: "Consultar a release publicada com maior build do Display" })
@ApiOkResponse({ type: DisplayLatestReleaseEntity })
@ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
latest(@Req() req: any)
```

## GET /api/display-updates/android/latest/download

Baixar a APK publicada com maior build do Display

Handler: `downloadLatest` (linha 38).

```ts
@ApiTags("display-updates-public")
@Controller("display-updates/android")
@Get("latest/download")
@ApiOperation({ summary: "Baixar a APK publicada com maior build do Display" })
@ApiHeader({ name: "If-None-Match", required: false, description: "ETag retornado em um download anterior." })
@ApiHeader({ name: "Range", required: false, description: "Intervalo de bytes processado por Express." })
@ApiOkResponse({ content: displayApkContent, headers: publicDisplayApkHeaders("public, max-age=60") })
@ApiResponse({ status: 206, description: "Intervalo de bytes da APK.", content: displayApkContent, headers: displayApkRangeHeaders })
@ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
@ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
@ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
downloadLatest(@Res() res: Response)
```

## GET /api/display-updates/android/public/releases/:id/download

Baixar uma APK publicada do Display pelo ID

Handler: `downloadPublished` (linha 53).

```ts
@ApiTags("display-updates-public")
@Controller("display-updates/android")
@Get("public/releases/:id/download")
@ApiOperation({ summary: "Baixar uma APK publicada do Display pelo ID" })
@ApiHeader({ name: "If-None-Match", required: false, description: "ETag retornado em um download anterior." })
@ApiHeader({ name: "Range", required: false, description: "Intervalo de bytes processado por Express." })
@ApiOkResponse({ content: displayApkContent, headers: publicDisplayApkHeaders("public, max-age=31536000, immutable") })
@ApiResponse({ status: 206, description: "Intervalo de bytes da APK.", content: displayApkContent, headers: displayApkRangeHeaders })
@ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
@ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
@ApiBadRequestResponse({ type: DisplayReleaseErrorEntity })
@ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
downloadPublished(@Param("id", ParseIntPipe) id: number, @Res() res: Response)
```
