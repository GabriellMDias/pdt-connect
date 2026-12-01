# DisplayMediaController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display-media/display-media.controller.ts)

## POST /api/display-media/images

Enviar imagem ao catálogo do Display

Handler: `uploadImage` (linha 96).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Post("images")
@Permissions("display-media:gerenciar")
@UseInterceptors(FileInterceptor("file"))
@ApiConsumes("multipart/form-data")
@ApiBody(FILE_UPLOAD_BODY)
@ApiOperation({ summary: "Enviar imagem ao catálogo do Display", description: "Requer display-media:gerenciar. Aceita JPEG, PNG e WebP. O SHA-256 identifica conteúdo repetido." })
@ApiCreatedResponse({ type: DisplayMediaEntity })
@ApiPayloadTooLargeResponse({ type: DisplayPairingErrorEntity })
uploadImage(@UploadedFile() file: Express.Multer.File | undefined)
```

## POST /api/display-media/videos

Enviar vídeo ao catálogo do Display

Handler: `uploadVideo` (linha 108).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Post("videos")
@Permissions("display-media:gerenciar")
@UseInterceptors(FileInterceptor("file"))
@ApiConsumes("multipart/form-data")
@ApiBody(FILE_UPLOAD_BODY)
@ApiOperation({ summary: "Enviar vídeo ao catálogo do Display", description: "Requer display-media:gerenciar. Aceita MP4 e WebM. A validação examina MIME, extensão e assinatura inicial." })
@ApiCreatedResponse({ type: DisplayMediaEntity })
@ApiPayloadTooLargeResponse({ type: DisplayPairingErrorEntity })
uploadVideo(@UploadedFile() file: Express.Multer.File | undefined)
```

## GET /api/display-media

Listar mídias por tipo e página

Handler: `listMedia` (linha 120).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Get()
@Permissions("display-media:consultar")
@ApiOperation({ summary: "Listar mídias por tipo e página", description: "Requer display-media:consultar. Ordena pela criação e pelo ID, ambos em ordem decrescente." })
@ApiOkResponse({ type: DisplayMediaListEntity })
listMedia(@Query() query: ListDisplayMediaQueryDto)
```

## GET /api/display-media/:id/content

Abrir o arquivo da mídia para prévia

Handler: `getMediaContent` (linha 128).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Get(":id/content")
@Permissions("display-media:consultar")
@ApiOperation({ summary: "Abrir o arquivo da mídia para prévia", description: "Requer display-media:consultar. A resposta usa cache privado e o MIME registrado. A ausência do registro ou do arquivo retorna 404." })
@ApiParam(idParameter)
@ApiHeader({ name: "Range", required: false })
@ApiHeader({ name: "If-None-Match", required: false })
@ApiOkResponse(displayMediaContentResponse)
@ApiResponse(displayMediaPartialContentResponse)
@ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
@ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
getMediaContent(@Param("id", new ParseUUIDPipe()) mediaId: string, @Res() response: Response)
```

## POST /api/display-media/playlists

Criar playlist vazia no catálogo

Handler: `createPlaylist` (linha 159).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Post("playlists")
@Permissions("display-media:gerenciar")
@ApiOperation({ summary: "Criar playlist vazia no catálogo", description: "Requer display-media:gerenciar. O tempo padrão de exibição é 10 segundos." })
@ApiCreatedResponse({ type: DisplayMediaPlaylistEntity })
createPlaylist(@Body() dto: CreateDisplayMediaPlaylistDto)
```

## GET /api/display-media/playlists

Listar resumos das playlists por página

Handler: `listPlaylists` (linha 167).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Get("playlists")
@Permissions("display-media:consultar")
@ApiOperation({ summary: "Listar resumos das playlists por página", description: "Requer display-media:consultar. Retorna a contagem de itens por playlist e ordena pela última atualização." })
@ApiOkResponse({ type: DisplayMediaPlaylistListEntity })
listPlaylists(@Query() query: ListDisplayMediaPlaylistsQueryDto)
```

## GET /api/display-media/playlists/:id

Consultar playlist e os itens na ordem atual

Handler: `getPlaylist` (linha 175).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Get("playlists/:id")
@Permissions("display-media:consultar")
@ApiOperation({ summary: "Consultar playlist e os itens na ordem atual", description: "Requer display-media:consultar." })
@ApiParam(idParameter)
@ApiOkResponse({ type: DisplayMediaPlaylistEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
getPlaylist(@Param("id", new ParseUUIDPipe()) playlistId: string)
```

## PATCH /api/display-media/playlists/:id

Editar título ou duração padrão da playlist

Handler: `updatePlaylist` (linha 185).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Patch("playlists/:id")
@Permissions("display-media:gerenciar")
@ApiOperation({ summary: "Editar título ou duração padrão da playlist", description: "Requer display-media:gerenciar. A edição incrementa a revisão de conteúdo dos Displays associados." })
@ApiParam(idParameter)
@ApiOkResponse({ type: DisplayMediaPlaylistEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
updatePlaylist(@Param("id", new ParseUUIDPipe()) playlistId: string, @Body() dto: UpdateDisplayMediaPlaylistDto)
```

## DELETE /api/display-media/playlists/:id

Excluir playlist sem associações a Displays

Handler: `deletePlaylist` (linha 198).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Delete("playlists/:id")
@Permissions("display-media:gerenciar")
@ApiOperation({ summary: "Excluir playlist sem associações a Displays", description: "Requer display-media:gerenciar. Apaga os itens da playlist e preserva as mídias. Um vínculo ativo ou inativo impede a exclusão." })
@ApiParam(idParameter)
@ApiOkResponse({ type: DeletedDisplayMediaPlaylistEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiConflictResponse({ type: DisplayPairingErrorEntity })
deletePlaylist(@Param("id", new ParseUUIDPipe()) playlistId: string)
```

## POST /api/display-media/playlists/:id/items

Acrescentar uma mídia ao fim da playlist

Handler: `addPlaylistItem` (linha 209).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Post("playlists/:id/items")
@Permissions("display-media:gerenciar")
@ApiOperation({ summary: "Acrescentar uma mídia ao fim da playlist", description: "Requer display-media:gerenciar. Uma mídia pode aparecer em mais de um item." })
@ApiParam(idParameter)
@ApiCreatedResponse({ type: DisplayMediaPlaylistEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
addPlaylistItem(@Param("id", new ParseUUIDPipe()) playlistId: string, @Body() dto: AddDisplayMediaPlaylistItemDto)
```

## DELETE /api/display-media/playlists/:id/items/:itemId

Retirar item da playlist e compactar suas posições

Handler: `removePlaylistItem` (linha 222).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Delete("playlists/:id/items/:itemId")
@Permissions("display-media:gerenciar")
@ApiOperation({ summary: "Retirar item da playlist e compactar suas posições", description: "Requer display-media:gerenciar. A mídia continua no catálogo." })
@ApiParam(idParameter)
@ApiParam({ name: "itemId", schema: { type: "string", format: "uuid" } })
@ApiOkResponse({ type: DisplayMediaPlaylistEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
removePlaylistItem(@Param("id", new ParseUUIDPipe()) playlistId: string, @Param("itemId", new ParseUUIDPipe()) itemId: string)
```

## PATCH /api/display-media/playlists/:id/items/order

Reordenar todos os itens da playlist

Handler: `reorderPlaylistItems` (linha 236).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
@Patch("playlists/:id/items/order")
@Permissions("display-media:gerenciar")
@ApiOperation({ summary: "Reordenar todos os itens da playlist", description: "Requer display-media:gerenciar. Envie todos os IDs de itens da playlist exatamente uma vez." })
@ApiParam(idParameter)
@ApiOkResponse({ type: DisplayMediaPlaylistEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
reorderPlaylistItems(@Param("id", new ParseUUIDPipe()) playlistId: string, @Body() dto: ReorderDisplayMediaPlaylistItemsDto)
```
