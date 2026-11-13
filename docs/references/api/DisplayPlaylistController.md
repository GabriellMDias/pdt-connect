# DisplayPlaylistController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display-playlist.controller.ts)

## GET /api/displays/:displayId/playlists

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `list` (linha 29).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Get()
@Permissions("displays:consultar")
list(@Param("displayId", new ParseUUIDPipe()) displayId: string)
```

## POST /api/displays/:displayId/playlists

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 35).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Post()
@Permissions("displays:editar")
create(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Body() dto: CreateDisplayPlaylistAssignmentDto)
```

## PATCH /api/displays/:displayId/playlists/order

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `reorder` (linha 44).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Patch("order")
@Permissions("displays:editar")
reorder(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Body() dto: ReorderDisplayPlaylistAssignmentsDto)
```

## PATCH /api/displays/:displayId/playlists/:assignmentId/active

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `toggle` (linha 53).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Patch(":assignmentId/active")
@Permissions("displays:editar")
toggle(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string, @Body() dto: ToggleDisplayPlaylistAssignmentDto)
```

## PATCH /api/displays/:displayId/playlists/:assignmentId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 63).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Patch(":assignmentId")
@Permissions("displays:editar")
update(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string, @Body() dto: UpdateDisplayPlaylistAssignmentDto)
```

## DELETE /api/displays/:displayId/playlists/:assignmentId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 73).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Delete(":assignmentId")
@Permissions("displays:editar")
remove(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string)
```
