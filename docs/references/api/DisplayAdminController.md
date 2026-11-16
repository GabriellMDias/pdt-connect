# DisplayAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display-admin.controller.ts)

## GET /api/displays

Listar Displays com resumo de conexão e diagnóstico

Handler: `listDisplays` (linha 61).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Get()
@ApiOperation({ summary: "Listar Displays com resumo de conexão e diagnóstico", description: "Requer displays:consultar." })
@ApiOkResponse({ schema: displayAdminListSchema })
@Permissions("displays:consultar")
listDisplays()
```

## POST /api/displays

Criar um cadastro lógico de Display

Handler: `createDisplay` (linha 69).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Post()
@ApiOperation({ summary: "Criar um cadastro lógico de Display", description: "Requer displays:editar." })
@ApiCreatedResponse({ schema: displayAdminDetailSchema })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@Permissions("displays:editar")
createDisplay(@Body() dto: CreateDisplayDto)
```

## GET /api/displays/:id

Consultar a configuração e o diagnóstico de um Display

Handler: `getDisplay` (linha 78).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Get(":id")
@ApiOperation({ summary: "Consultar a configuração e o diagnóstico de um Display", description: "Requer displays:consultar." })
@ApiParam(displayIdParameter)
@ApiOkResponse({ schema: displayAdminDetailSchema })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@Permissions("displays:consultar")
getDisplay(@Param("id", new ParseUUIDPipe()) displayId: string)
```

## PATCH /api/displays/:id

Editar a configuração do Display usando sua revisão atual

Handler: `updateDisplay` (linha 89).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Patch(":id")
@ApiOperation({ summary: "Editar a configuração do Display usando sua revisão atual", description: "Requer displays:editar." })
@ApiParam(displayIdParameter)
@ApiOkResponse({ schema: displayAdminDetailSchema })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiConflictResponse({ type: DisplayPairingErrorEntity, description: "A revisão da configuração mudou." })
@Permissions("displays:editar")
updateDisplay(@Param("id", new ParseUUIDPipe()) displayId: string, @Body() dto: UpdateDisplayConfigurationDto)
```

## POST /api/displays/:id/unlink

Desvincular a TV e revogar sua credencial

Handler: `unlinkDisplay` (linha 104).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Post(":id/unlink")
@ApiOperation({ summary: "Desvincular a TV e revogar sua credencial", description: "Requer displays:editar." })
@ApiParam(displayIdParameter)
@ApiOkResponse({ schema: displayAdminDetailSchema })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiConflictResponse({ type: DisplayPairingErrorEntity, description: "Vínculo ausente ou versão da credencial obsoleta." })
@HttpCode(200)
@Permissions("displays:editar")
unlinkDisplay(@Req() req: any, @Param("id", new ParseUUIDPipe()) displayId: string, @Body() dto: UnlinkDisplayDto)
```

## POST /api/displays/:id/link

Vincular uma TV pendente pelo código de pareamento

Handler: `linkDisplay` (linha 125).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Post(":id/link")
@ApiOperation({ summary: "Vincular uma TV pendente pelo código de pareamento", description: "Requer displays:vincular." })
@ApiParam(displayIdParameter)
@ApiOkResponse({ schema: displayAdminListItemSchema })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiConflictResponse({ type: DisplayPairingErrorEntity })
@ApiGoneResponse({ type: DisplayPairingErrorEntity, description: "Código de pareamento expirado." })
@HttpCode(200)
@Permissions("displays:vincular")
linkDisplay(@Req() req: any, @Param("id", new ParseUUIDPipe()) displayId: string, @Body() dto: LinkDisplayDto)
```

## DELETE /api/displays/:id

Excluir Display e remover seus vínculos e telemetria

Handler: `deleteDisplay` (linha 147).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Delete(":id")
@ApiOperation({ summary: "Excluir Display e remover seus vínculos e telemetria", description: "Requer displays:editar. Retorna as contagens removidas." })
@ApiParam(displayIdParameter)
@ApiOkResponse({ schema: displayAdminDeletionSchema })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@HttpCode(200)
@Permissions("displays:editar")
deleteDisplay(@Param("id", new ParseUUIDPipe()) displayId: string)
```

## POST /api/displays/pairing/lookup

Localizar a TV pendente por código de pareamento

Handler: `lookupPairing` (linha 160).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Post("pairing/lookup")
@ApiOperation({ summary: "Localizar a TV pendente por código de pareamento", description: "Requer displays:vincular." })
@ApiOkResponse({ schema: displayAdminPairingLookupSchema })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiConflictResponse({ type: DisplayPairingErrorEntity })
@ApiGoneResponse({ type: DisplayPairingErrorEntity, description: "Código de pareamento expirado." })
@HttpCode(200)
@Permissions("displays:vincular")
lookupPairing(@Body() dto: LookupDisplayPairingDto)
```
