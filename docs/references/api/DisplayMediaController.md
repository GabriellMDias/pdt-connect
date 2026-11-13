# DisplayMediaController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display-media/display-media.controller.ts)

## POST /api/display-media/images

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `uploadImage` (linha 67).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
uploadImage(@UploadedFile() file: Express.Multer.File | undefined)
```

## POST /api/display-media/videos

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `uploadVideo` (linha 76).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
uploadVideo(@UploadedFile() file: Express.Multer.File | undefined)
```

## GET /api/display-media

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listMedia` (linha 85).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
listMedia(@Query() query: ListDisplayMediaQueryDto)
```

## GET /api/display-media/:id/content

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getMediaContent` (linha 91).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
getMediaContent(@Param("id", new ParseUUIDPipe()) mediaId: string, @Res() response: Response)
```

## POST /api/display-media/playlists

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `createPlaylist` (linha 113).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
createPlaylist(@Body() dto: CreateDisplayMediaPlaylistDto)
```

## GET /api/display-media/playlists

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listPlaylists` (linha 119).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
listPlaylists(@Query() query: ListDisplayMediaPlaylistsQueryDto)
```

## GET /api/display-media/playlists/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getPlaylist` (linha 125).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
getPlaylist(@Param("id", new ParseUUIDPipe()) playlistId: string)
```

## PATCH /api/display-media/playlists/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updatePlaylist` (linha 131).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
updatePlaylist(@Param("id", new ParseUUIDPipe()) playlistId: string, @Body() dto: UpdateDisplayMediaPlaylistDto)
```

## DELETE /api/display-media/playlists/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `deletePlaylist` (linha 140).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
deletePlaylist(@Param("id", new ParseUUIDPipe()) playlistId: string)
```

## POST /api/display-media/playlists/:id/items

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `addPlaylistItem` (linha 146).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
addPlaylistItem(@Param("id", new ParseUUIDPipe()) playlistId: string, @Body() dto: AddDisplayMediaPlaylistItemDto)
```

## DELETE /api/display-media/playlists/:id/items/:itemId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `removePlaylistItem` (linha 155).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
removePlaylistItem(@Param("id", new ParseUUIDPipe()) playlistId: string, @Param("itemId", new ParseUUIDPipe()) itemId: string)
```

## PATCH /api/display-media/playlists/:id/items/order

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `reorderPlaylistItems` (linha 164).

```ts
@ApiTags("display-media")
@ApiBearerAuth()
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
reorderPlaylistItems(@Param("id", new ParseUUIDPipe()) playlistId: string, @Body() dto: ReorderDisplayMediaPlaylistItemsDto)
```
