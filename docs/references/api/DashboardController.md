# DashboardController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/dashboard-builder/dashboard.controller.ts)

## GET /api/dashboards

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `list` (linha 92).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Get()
@PermissionsAny("dashboards:consultar", "dashboards:manter")
list()
```

## POST /api/dashboards

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 95).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Post()
@Permissions("dashboards:manter")
create(@Body() dto: CreateDashboardDto)
```

## PATCH /api/dashboards/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 100).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Patch(":id")
@Permissions("dashboards:manter")
update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateDashboardDto)
```

## DELETE /api/dashboards/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 106).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Delete(":id")
@Permissions("dashboards:manter")
remove(@Param("id", ParseUUIDPipe) id: string)
```

## GET /api/dashboards/:id/draft

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `draft` (linha 111).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Get(":id/draft")
@Permissions("dashboards:manter")
draft(@Param("id", ParseUUIDPipe) id: string)
```

## PATCH /api/dashboards/:id/draft

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `save` (linha 116).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Patch(":id/draft")
@Permissions("dashboards:manter")
save(@Param("id", ParseUUIDPipe) id: string, @Body() dto: SaveDashboardDto)
```

## POST /api/dashboards/:id/publish

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `publish` (linha 122).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Post(":id/publish")
@Permissions("dashboards:publicar")
publish(@Param("id", ParseUUIDPipe) id: string, @Body() dto: PublishDashboardDto)
```

## POST /api/dashboards/:id/query

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `query` (linha 128).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Post(":id/query")
@Permissions("dashboards:manter")
query(@Param("id", ParseUUIDPipe) id: string, @Body() dto: DashboardQueryDto, @Req() req: Request)
```

## GET /api/dashboards/:id/draft/parameters/:name/options

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `options` (linha 135).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Get(":id/draft/parameters/:name/options")
@Permissions("dashboards:manter")
options(@Param("id", ParseUUIDPipe) id: string, @Param("name") name: string, @Req() req: Request)
```

## GET /api/dashboards/:id/draft/parameters/:name/options-page

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `optionsPage` (linha 144).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Get(":id/draft/parameters/:name/options-page")
@Permissions("dashboards:manter")
optionsPage(@Param("id", ParseUUIDPipe) id: string, @Param("name") name: string, @Query("search") search: string = "", @Query("offset") offset: string = "0", @Query("limit") limit: string = "100", @Req() req: Request)
```

## POST /api/dashboards/:id/draft/parameters/:name/options-selected

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `selectedOptions` (linha 164).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Post(":id/draft/parameters/:name/options-selected")
@Permissions("dashboards:manter")
selectedOptions(@Param("id", ParseUUIDPipe) id: string, @Param("name") name: string, @Body("values") values: unknown, @Req() req: Request)
```

## POST /api/dashboards/:id/draft/levels/:level/components/:component/execute

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `execute` (linha 174).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Post(":id/draft/levels/:level/components/:component/execute")
@Permissions("dashboards:manter")
execute(@Param("id", ParseUUIDPipe) id: string, @Param("level") level: string, @Param("component") component: string, @Body() dto: ExecuteDashboardDto, @Req() req: Request)
```

## GET /api/dashboards/:id/launchers

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `launchers` (linha 193).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Get(":id/launchers")
@Permissions("dashboards:manter")
launchers(@Param("id", ParseUUIDPipe) id: string)
```

## POST /api/dashboards/:id/draft/levels/:level/components/:component/blocks

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `blocks` (linha 198).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Post(":id/draft/levels/:level/components/:component/blocks")
@Permissions("dashboards:manter")
blocks(@Param("id", ParseUUIDPipe) id: string, @Param("level") level: string, @Param("component") component: string, @Body() dto: DashboardBlocksDto, @Req() req: Request)
```

## POST /api/dashboards/:id/draft/levels/:level/components/:component/distinct

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `distinct` (linha 209).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Post(":id/draft/levels/:level/components/:component/distinct")
@Permissions("dashboards:manter")
distinct(@Param("id", ParseUUIDPipe) id: string, @Param("level") level: string, @Param("component") component: string, @Body() dto: DashboardDistinctDto, @Req() req: Request)
```

## POST /api/dashboards/:id/draft/levels/:level/components/:component/export

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `exportTable` (linha 220).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Post(":id/draft/levels/:level/components/:component/export")
@Permissions("dashboards:manter")
exportTable(@Param("id", ParseUUIDPipe) id: string, @Param("level") level: string, @Param("component") component: string, @Body() dto: DashboardExportDto, @Req() req: Request)
```

## POST /api/dashboards/:id/launchers

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `createLauncher` (linha 231).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Post(":id/launchers")
@Permissions("dashboards:manter")
createLauncher(@Param("id", ParseUUIDPipe) id: string, @Body() dto: DashboardLauncherDto)
```

## PATCH /api/dashboards/:id/launchers/:launcherId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateLauncher` (linha 237).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Patch(":id/launchers/:launcherId")
@Permissions("dashboards:manter")
updateLauncher(@Param("id", ParseUUIDPipe) id: string, @Param("launcherId", ParseUUIDPipe) launcherId: string, @Body() dto: UpdateDashboardLauncherDto)
```

## DELETE /api/dashboards/:id/launchers/:launcherId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `deleteLauncher` (linha 246).

```ts
@ApiTags("dashboards")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboards")
@Delete(":id/launchers/:launcherId")
@Permissions("dashboards:manter")
deleteLauncher(@Param("id", ParseUUIDPipe) id: string, @Param("launcherId", ParseUUIDPipe) launcherId: string)
```
