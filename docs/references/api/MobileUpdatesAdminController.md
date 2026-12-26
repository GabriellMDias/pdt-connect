# MobileUpdatesAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-updates/mobile-updates-admin.controller.ts)

## GET /api/mobile-updates/android/releases

Listar releases Android do PDT Mobile, inclusive rascunhos

Handler: `listAndroidReleases` (linha 68).

```ts
@ApiTags("mobile-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: AndroidReleaseErrorEntity })
@ApiForbiddenResponse({ type: AndroidReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("mobile-updates/android")
@Get("releases")
@PermissionsAny(
    "mobile-releases:consultar",
    "mobile-releases:publicar",
    "mobile-releases:baixar",
  )
@ApiOperation({
    summary: "Listar releases Android do PDT Mobile, inclusive rascunhos",
    description: "Ordena por build decrescente. Requer mobile-releases:consultar, mobile-releases:publicar ou mobile-releases:baixar.",
  })
@ApiOkResponse({ type: MobileAdminReleaseEntity, isArray: true })
listAndroidReleases(@Req() req: any)
```

## POST /api/mobile-updates/android/releases

Enviar APK para o canal Android do PDT Mobile

Handler: `uploadAndroidRelease` (linha 83).

```ts
@ApiTags("mobile-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: AndroidReleaseErrorEntity })
@ApiForbiddenResponse({ type: AndroidReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("mobile-updates/android")
@Post("releases")
@ApiOperation({
    summary: "Enviar APK para o canal Android do PDT Mobile",
    description: "Requer mobile-releases:publicar. O build deve ser único no canal. publishNow publica e destaca a release. O preflight Android é responsável pela validação da assinatura e do versionCode do arquivo.",
  })
@ApiCreatedResponse({ type: MobileAdminReleaseEntity })
@ApiBadRequestResponse({ type: AndroidReleaseErrorEntity })
@ApiConflictResponse({ type: AndroidReleaseErrorEntity })
@ApiPayloadTooLargeResponse({ type: AndroidReleaseErrorEntity })
@ApiInternalServerErrorResponse({ type: AndroidReleaseErrorEntity })
@Permissions("mobile-releases:publicar")
@UseInterceptors(
    FileInterceptor("file", {
      storage: androidUploadStorage(AppReleaseProduct.PDT_MOBILE),
      limits: {
        fileSize: releaseUploadMaxBytes(AppReleaseProduct.PDT_MOBILE),
      },
    }),
    AndroidReleaseCleanupInterceptor,
  )
@ApiConsumes("multipart/form-data")
@ApiBody({
    schema: {
      type: "object",
      properties: {
        file: { type: "string", format: "binary" },
        versionName: { type: "string", example: "1.2.1", maxLength: 32 },
        buildNumber: { type: "integer", example: 10201, minimum: 1 },
        changelog: { type: "string" },
        required: { type: "boolean" },
        publishNow: { type: "boolean" },
      },
      required: ["file", "versionName", "buildNumber"],
    },
  })
uploadAndroidRelease(@UploadedFile() file: Express.Multer.File, @Body() dto: CreateMobileReleaseDto, @Req() req: any)
```

## PATCH /api/mobile-updates/android/releases/:id

Alterar publicação, destaque, exigência ou changelog do PDT Mobile

Handler: `updateAndroidRelease` (linha 131).

```ts
@ApiTags("mobile-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: AndroidReleaseErrorEntity })
@ApiForbiddenResponse({ type: AndroidReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("mobile-updates/android")
@Patch("releases/:id")
@Permissions("mobile-releases:publicar")
@ApiOperation({
    summary: "Alterar publicação, destaque, exigência ou changelog do PDT Mobile",
    description: "Requer mobile-releases:publicar. Despublicar remove o destaque e limpa publishedAt. Remover o destaque não promove outra linha automaticamente.",
  })
@ApiParam({ name: "id", schema: { type: "integer" } })
@ApiOkResponse({ type: MobileAdminReleaseEntity })
@ApiBadRequestResponse({ type: AndroidReleaseErrorEntity })
@ApiNotFoundResponse({ type: AndroidReleaseErrorEntity })
updateAndroidRelease(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateMobileReleaseDto, @Req() req: any)
```

## GET /api/mobile-updates/android/releases/:id/download

Baixar APK do PDT Mobile pela administração, inclusive rascunho

Handler: `downloadAndroidRelease` (linha 149).

```ts
@ApiTags("mobile-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: AndroidReleaseErrorEntity })
@ApiForbiddenResponse({ type: AndroidReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("mobile-updates/android")
@Get("releases/:id/download")
@ApiOperation({
    summary: "Baixar APK do PDT Mobile pela administração, inclusive rascunho",
    description: "Requer mobile-releases:consultar, mobile-releases:publicar ou mobile-releases:baixar.",
  })
@ApiParam({ name: "id", schema: { type: "integer" } })
@ApiHeader({ name: "Range", required: false })
@ApiHeader({ name: "If-None-Match", required: false })
@ApiOkResponse(mobileApkResponse)
@ApiResponse(mobileApkPartialResponse)
@ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
@ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
@ApiBadRequestResponse({ type: AndroidReleaseErrorEntity })
@ApiNotFoundResponse({ type: AndroidReleaseErrorEntity })
@PermissionsAny(
    "mobile-releases:consultar",
    "mobile-releases:publicar",
    "mobile-releases:baixar",
  )
downloadAndroidRelease(@Param("id", ParseIntPipe) id: number, @Res() res: Response)
```
