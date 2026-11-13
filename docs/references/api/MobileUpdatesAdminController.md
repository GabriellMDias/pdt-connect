# MobileUpdatesAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-updates/mobile-updates-admin.controller.ts)

## GET /api/mobile-updates/android/releases

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listAndroidReleases` (linha 71).

```ts
@ApiTags("mobile-updates-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("mobile-updates/android")
@Get("releases")
@PermissionsAny(
    "mobile-releases:consultar",
    "mobile-releases:publicar",
    "mobile-releases:baixar",
  )
@ApiOkResponse({ type: Object, isArray: true })
listAndroidReleases(@Req() req: any)
```

## POST /api/mobile-updates/android/releases

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `uploadAndroidRelease` (linha 82).

```ts
@ApiTags("mobile-updates-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("mobile-updates/android")
@Post("releases")
@Permissions("mobile-releases:publicar")
@UseInterceptors(
    FileInterceptor("file", {
      storage: tempApkStorage(),
      limits: {
        fileSize: releaseUploadMaxBytes(AppReleaseProduct.PDT_MOBILE),
      },
    }),
  )
@ApiConsumes("multipart/form-data")
@ApiBody({
    schema: {
      type: "object",
      properties: {
        file: { type: "string", format: "binary" },
        versionName: { type: "string", example: "1.2.1" },
        buildNumber: { type: "integer", example: 10201 },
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

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateAndroidRelease` (linha 124).

```ts
@ApiTags("mobile-updates-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("mobile-updates/android")
@Patch("releases/:id")
@Permissions("mobile-releases:publicar")
@ApiOkResponse({ type: Object })
updateAndroidRelease(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateMobileReleaseDto, @Req() req: any)
```

## GET /api/mobile-updates/android/releases/:id/download

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `downloadAndroidRelease` (linha 135).

```ts
@ApiTags("mobile-updates-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("mobile-updates/android")
@Get("releases/:id/download")
@PermissionsAny(
    "mobile-releases:consultar",
    "mobile-releases:publicar",
    "mobile-releases:baixar",
  )
downloadAndroidRelease(@Param("id", ParseIntPipe) id: number, @Res() res: Response)
```
