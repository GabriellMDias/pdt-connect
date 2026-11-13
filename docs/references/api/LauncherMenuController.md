# LauncherMenuController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/launcher-menu/launcher-menu.controller.ts)

## GET /api/launcher-menu/sections

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `list` (linha 29).

```ts
@ApiTags("launcher-menu")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("launcher-menu/sections")
@Get()
list()
```

## POST /api/launcher-menu/sections

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 34).

```ts
@ApiTags("launcher-menu")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("launcher-menu/sections")
@Post()
@PermissionsAny("reports:manter", "dashboards:manter")
create(@Body() dto: CreateLauncherMenuSectionDto)
```

## PATCH /api/launcher-menu/sections/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 40).

```ts
@ApiTags("launcher-menu")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("launcher-menu/sections")
@Patch(":id")
@PermissionsAny("reports:manter", "dashboards:manter")
update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateLauncherMenuSectionDto)
```

## DELETE /api/launcher-menu/sections/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 49).

```ts
@ApiTags("launcher-menu")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("launcher-menu/sections")
@Delete(":id")
@PermissionsAny("reports:manter", "dashboards:manter")
remove(@Param("id", ParseUUIDPipe) id: string)
```
