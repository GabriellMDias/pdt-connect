# DisplayUpdatesAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-updates/display-updates-admin.controller.ts)

## GET /api/display-updates/android/releases

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `list` (linha 70).

```ts
@ApiTags("display-updates-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
@Get("releases")
@PermissionsAny(
    "display-releases:consultar",
    "display-releases:publicar",
    "display-releases:baixar",
  )
@ApiOkResponse({ type: Object, isArray: true })
list(@Req() req: any)
```

## POST /api/display-updates/android/releases

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `upload` (linha 81).

```ts
@ApiTags("display-updates-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
@Post("releases")
@Permissions("display-releases:publicar")
@UseInterceptors(
    FileInterceptor("file", {
      storage: tempStorage,
      limits: {
        fileSize: releaseUploadMaxBytes(AppReleaseProduct.PDT_DISPLAY),
      },
    }),
  )
@ApiConsumes("multipart/form-data")
@ApiBody({
    schema: {
      type: "object",
      properties: {
        file: { type: "string", format: "binary" },
        versionName: { type: "string", example: "1.2.0" },
        buildNumber: { type: "integer", example: 12 },
        changelog: { type: "string" },
        required: { type: "boolean" },
        publishNow: { type: "boolean" },
      },
      required: ["file", "versionName", "buildNumber"],
    },
  })
upload(@UploadedFile() file: Express.Multer.File, @Body() dto: CreateMobileReleaseDto, @Req() req: any)
```

## PATCH /api/display-updates/android/releases/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 123).

```ts
@ApiTags("display-updates-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
@Patch("releases/:id")
@Permissions("display-releases:publicar")
update(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateMobileReleaseDto, @Req() req: any)
```

## DELETE /api/display-updates/android/releases/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 133).

```ts
@ApiTags("display-updates-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
@Delete("releases/:id")
@HttpCode(204)
@Permissions("display-releases:excluir")
remove(@Param("id", ParseIntPipe) id: number): Promise<void>
```

## GET /api/display-updates/android/releases/:id/download

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `download` (linha 140).

```ts
@ApiTags("display-updates-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
@Get("releases/:id/download")
@PermissionsAny(
    "display-releases:consultar",
    "display-releases:publicar",
    "display-releases:baixar",
  )
download(@Param("id", ParseIntPipe) id: number, @Res() res: Response)
```
