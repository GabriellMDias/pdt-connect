# DisplayAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display-admin.controller.ts)

## GET /api/displays

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listDisplays` (linha 32).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Get()
@Permissions("displays:consultar")
listDisplays()
```

## POST /api/displays

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `createDisplay` (linha 38).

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

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getDisplay` (linha 44).

```ts
@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
@Get(":id")
@Permissions("displays:consultar")
getDisplay(@Param("id", new ParseUUIDPipe()) displayId: string)
```

## PATCH /api/displays/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateDisplay` (linha 50).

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

Handler: `unlinkDisplay` (linha 59).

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

Handler: `linkDisplay` (linha 74).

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

Handler: `deleteDisplay` (linha 89).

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

Handler: `lookupPairing` (linha 96).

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
