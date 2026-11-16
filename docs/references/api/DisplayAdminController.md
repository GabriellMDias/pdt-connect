# DisplayAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display-admin.controller.ts)

## GET /api/displays

Listar Displays com resumo de conexão e diagnóstico

Handler: `listDisplays` (linha 46).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Get()
@ApiOperation({ summary: "Listar Displays com resumo de conexão e diagnóstico", description: "Requer displays:consultar." })
@ApiExtraModels(DisplayConfigurationStoreEntity)
@ApiOkResponse({ schema: displayAdminListSchema })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@Permissions("displays:consultar")
listDisplays()
```

## POST /api/displays

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `createDisplay` (linha 57).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Post()
@Permissions("displays:editar")
createDisplay(@Body() dto: CreateDisplayDto)
```

## GET /api/displays/:id

Consultar a configuração e o diagnóstico de um Display

Handler: `getDisplay` (linha 63).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Get(":id")
@ApiOperation({ summary: "Consultar a configuração e o diagnóstico de um Display", description: "Requer displays:consultar." })
@ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
@ApiParam({ name: "id", type: String, format: "uuid", description: "ID lógico do cadastro Display." })
@ApiOkResponse({ schema: displayAdminDetailSchema })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@Permissions("displays:consultar")
getDisplay(@Param("id", new ParseUUIDPipe()) displayId: string)
```

## PATCH /api/displays/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateDisplay` (linha 77).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Patch(":id")
@Permissions("displays:editar")
updateDisplay(@Param("id", new ParseUUIDPipe()) displayId: string, @Body() dto: UpdateDisplayConfigurationDto)
```

## POST /api/displays/:id/unlink

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `unlinkDisplay` (linha 86).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Post(":id/unlink")
@HttpCode(200)
@Permissions("displays:editar")
unlinkDisplay(@Req() req: any, @Param("id", new ParseUUIDPipe()) displayId: string, @Body() dto: UnlinkDisplayDto)
```

## POST /api/displays/:id/link

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `linkDisplay` (linha 101).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Post(":id/link")
@HttpCode(200)
@Permissions("displays:vincular")
linkDisplay(@Req() req: any, @Param("id", new ParseUUIDPipe()) displayId: string, @Body() dto: LinkDisplayDto)
```

## DELETE /api/displays/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `deleteDisplay` (linha 116).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Delete(":id")
@HttpCode(200)
@Permissions("displays:editar")
deleteDisplay(@Param("id", new ParseUUIDPipe()) displayId: string)
```

## POST /api/displays/pairing/lookup

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `lookupPairing` (linha 123).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Post("pairing/lookup")
@HttpCode(200)
@Permissions("displays:vincular")
lookupPairing(@Body() dto: LookupDisplayPairingDto)
```
