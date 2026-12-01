# DisplayPlaylistController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display-playlist.controller.ts)

## GET /api/displays/:displayId/playlists

Listar playlists associadas ao Display lógico

Handler: `list` (linha 52).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Get()
@Permissions("displays:consultar")
@ApiOperation({ summary: "Listar playlists associadas ao Display lógico", description: "Requer displays:consultar. Inclui vínculos inativos por posição, o fuso e as revisões do Display." })
@ApiOkResponse({ type: DisplayPlaylistsEntity })
list(@Param("displayId", new ParseUUIDPipe()) displayId: string)
```

## POST /api/displays/:displayId/playlists

Associar uma playlist existente ao Display

Handler: `create` (linha 60).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Post()
@Permissions("displays:editar")
@ApiOperation({ summary: "Associar uma playlist existente ao Display", description: "Requer displays:editar e fuso IANA válido. Acrescenta ao fim, ativa por padrão e incrementa as duas revisões." })
@ApiCreatedResponse({ type: DisplayPlaylistsEntity })
@ApiConflictResponse({ type: DisplayPairingErrorEntity })
create(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Body() dto: CreateDisplayPlaylistAssignmentDto)
```

## PATCH /api/displays/:displayId/playlists/order

Reordenar todas as associações de um Display

Handler: `reorder` (linha 72).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Patch("order")
@Permissions("displays:editar")
@ApiOperation({ summary: "Reordenar todas as associações de um Display", description: "Requer displays:editar. Envie todos os UUIDs de associação atuais exatamente uma vez, inclusive os inativos." })
@ApiOkResponse({ type: DisplayPlaylistsEntity })
reorder(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Body() dto: ReorderDisplayPlaylistAssignmentsDto)
```

## PATCH /api/displays/:displayId/playlists/:assignmentId/active

Ativar ou desativar uma associação de playlist

Handler: `toggle` (linha 83).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Patch(":assignmentId/active")
@Permissions("displays:editar")
@ApiOperation({ summary: "Ativar ou desativar uma associação de playlist", description: "Requer displays:editar. Altera o indicador active e as revisões do Display." })
@ApiParam(assignmentIdParameter)
@ApiOkResponse({ type: DisplayPlaylistsEntity })
toggle(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string, @Body() dto: ToggleDisplayPlaylistAssignmentDto)
```

## PATCH /api/displays/:displayId/playlists/:assignmentId

Substituir a regra de agendamento da associação

Handler: `update` (linha 96).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Patch(":assignmentId")
@Permissions("displays:editar")
@ApiOperation({ summary: "Substituir a regra de agendamento da associação", description: "Requer displays:editar e fuso IANA válido. Envie a regra completa do tipo selecionado." })
@ApiParam(assignmentIdParameter)
@ApiOkResponse({ type: DisplayPlaylistsEntity })
update(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string, @Body() dto: UpdateDisplayPlaylistAssignmentDto)
```

## DELETE /api/displays/:displayId/playlists/:assignmentId

Desvincular a playlist e compactar a ordem

Handler: `remove` (linha 109).

```ts
@ApiTags("display-playlists")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
@Delete(":assignmentId")
@Permissions("displays:editar")
@ApiOperation({ summary: "Desvincular a playlist e compactar a ordem", description: "Requer displays:editar. Remove a associação deste Display e preserva a playlist e suas mídias." })
@ApiParam(assignmentIdParameter)
@ApiOkResponse({ type: DisplayPlaylistsEntity })
remove(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string)
```
