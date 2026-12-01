# MobileUpdatesPublicController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-updates/mobile-updates-public.controller.ts)

## GET /api/mobile-updates/android/latest

Consultar a release Android publicada que o PDT Mobile recebe

Handler: `getLatestAndroidRelease` (linha 28).

```ts
@ApiTags("mobile-updates-public")
@Controller("mobile-updates/android")
@Get("latest")
@ApiOperation({
    summary: "Consultar a release Android publicada que o PDT Mobile recebe",
    description: "A seleção prioriza destaque, data de publicação, build e data de criação, em ordem decrescente. O downloadUrl aponta para latest/download e pode resolver outra publicação se o canal mudar.",
  })
@ApiOkResponse({ type: MobileLatestReleaseEntity })
@ApiNotFoundResponse({ type: AndroidReleaseErrorEntity })
getLatestAndroidRelease(@Req() req: any)
```

## GET /api/mobile-updates/android/latest/download

Baixar a APK atualmente selecionada para o PDT Mobile

Handler: `downloadLatestAndroidRelease` (linha 39).

```ts
@ApiTags("mobile-updates-public")
@Controller("mobile-updates/android")
@Get("latest/download")
@ApiOperation({
    summary: "Baixar a APK atualmente selecionada para o PDT Mobile",
    description: "Resolve a publicação a cada chamada. Usa o download do Express e aceita intervalo e validação condicional.",
  })
@ApiHeader({ name: "Range", required: false })
@ApiHeader({ name: "If-None-Match", required: false })
@ApiOkResponse(mobileApkResponse)
@ApiResponse(mobileApkPartialResponse)
@ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
@ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
@ApiNotFoundResponse({ type: AndroidReleaseErrorEntity })
downloadLatestAndroidRelease(@Res() res: Response)
```
