# DisplayUpdatesAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/mobile-updates/display-updates-admin.controller.ts)

## GET /api/display-updates/android/releases

Listar releases do PDT Display, inclusive rascunhos

Handler: `list` (linha 71).

```ts
@ApiTags("display-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayReleaseErrorEntity })
@ApiForbiddenResponse({ type: DisplayReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
@Get("releases")
@ApiOperation({
    summary: "Listar releases do PDT Display, inclusive rascunhos",
    description: "Requer uma das permissões display-releases:consultar, display-releases:publicar ou display-releases:baixar.",
  })
@PermissionsAny(
    "display-releases:consultar",
    "display-releases:publicar",
    "display-releases:baixar",
  )
@ApiOkResponse({ type: DisplayAdminReleaseEntity, isArray: true })
list(@Req() req: any)
```

## POST /api/display-updates/android/releases

Enviar APK para o canal do PDT Display

Handler: `upload` (linha 86).

```ts
@ApiTags("display-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayReleaseErrorEntity })
@ApiForbiddenResponse({ type: DisplayReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
@Post("releases")
@ApiOperation({
    summary: "Enviar APK para o canal do PDT Display",
    description: "Requer display-releases:publicar. O build deve superar todos os cadastrados no canal, inclusive rascunhos.",
  })
@ApiCreatedResponse({ type: DisplayAdminReleaseEntity })
@ApiBadRequestResponse({ type: DisplayReleaseErrorEntity })
@ApiConflictResponse({ type: DisplayReleaseErrorEntity })
@ApiPayloadTooLargeResponse({ type: DisplayReleaseErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayReleaseErrorEntity })
@Permissions("display-releases:publicar")
@UseInterceptors(
    FileInterceptor("file", {
      storage: androidUploadStorage(AppReleaseProduct.PDT_DISPLAY),
      limits: {
        fileSize: releaseUploadMaxBytes(AppReleaseProduct.PDT_DISPLAY),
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
        versionName: { type: "string", example: "1.2.0", maxLength: 32 },
        buildNumber: { type: "integer", example: 12, minimum: 1 },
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

Alterar publicação, destaque e changelog da release do Display

Handler: `update` (linha 134).

```ts
@ApiTags("display-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayReleaseErrorEntity })
@ApiForbiddenResponse({ type: DisplayReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
@Patch("releases/:id")
@ApiOperation({
    summary: "Alterar publicação, destaque e changelog da release do Display",
    description: "Requer display-releases:publicar.",
  })
@ApiOkResponse({ type: DisplayAdminReleaseEntity })
@ApiBadRequestResponse({ type: DisplayReleaseErrorEntity })
@ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
@ApiConflictResponse({ type: DisplayReleaseErrorEntity })
@Permissions("display-releases:publicar")
update(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateMobileReleaseDto, @Req() req: any)
```

## DELETE /api/display-updates/android/releases/:id

Excluir release do canal do PDT Display

Handler: `remove` (linha 152).

```ts
@ApiTags("display-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayReleaseErrorEntity })
@ApiForbiddenResponse({ type: DisplayReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
@Delete("releases/:id")
@ApiOperation({
    summary: "Excluir release do canal do PDT Display",
    description: "Requer display-releases:excluir.",
  })
@ApiNoContentResponse({ description: "Cadastro removido." })
@ApiBadRequestResponse({ type: DisplayReleaseErrorEntity })
@ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
@HttpCode(204)
@Permissions("display-releases:excluir")
remove(@Param("id", ParseIntPipe) id: number): Promise<void>
```

## GET /api/display-updates/android/releases/:id/download

Baixar APK do Display pela administração, inclusive rascunho

Handler: `download` (linha 166).

```ts
@ApiTags("display-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayReleaseErrorEntity })
@ApiForbiddenResponse({ type: DisplayReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
@Get("releases/:id/download")
@ApiOperation({
    summary: "Baixar APK do Display pela administração, inclusive rascunho",
    description: "Requer uma das permissões display-releases:consultar, display-releases:publicar ou display-releases:baixar.",
  })
@ApiHeader({ name: "Range", required: false })
@ApiHeader({ name: "If-None-Match", required: false })
@ApiOkResponse({ content: adminDisplayApkContent, headers: displayApkAttachmentHeaders })
@ApiResponse({ status: 206, description: "Intervalo de bytes da APK.", content: adminDisplayApkContent, headers: displayApkRangeHeaders })
@ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
@ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
@ApiBadRequestResponse({ type: DisplayReleaseErrorEntity })
@ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
@PermissionsAny(
    "display-releases:consultar",
    "display-releases:publicar",
    "display-releases:baixar",
  )
download(@Param("id", ParseIntPipe) id: number, @Res() res: Response)
```
