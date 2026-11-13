# DashboardRuntimeController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/dashboard-builder/dashboard.controller.ts)

## GET /api/dashboard-runtime/menu

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `menu` (linha 262).

```ts
@ApiTags("dashboard-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("dashboard-runtime")
@Get("menu")
menu(@Req() req: Request)
```

## POST /api/dashboard-runtime/launchers/:id/levels/:level/components/:component/blocks

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `blocks` (linha 265).

```ts
@ApiTags("dashboard-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("dashboard-runtime")
@Post("launchers/:id/levels/:level/components/:component/blocks")
blocks(@Param("id", ParseUUIDPipe) id: string, @Param("level") level: string, @Param("component") component: string, @Body() dto: DashboardBlocksDto, @Req() req: Request)
```

## POST /api/dashboard-runtime/launchers/:id/levels/:level/components/:component/distinct

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `distinct` (linha 275).

```ts
@ApiTags("dashboard-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("dashboard-runtime")
@Post("launchers/:id/levels/:level/components/:component/distinct")
distinct(@Param("id", ParseUUIDPipe) id: string, @Param("level") level: string, @Param("component") component: string, @Body() dto: DashboardDistinctDto, @Req() req: Request)
```

## POST /api/dashboard-runtime/launchers/:id/levels/:level/components/:component/export

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `exportTable` (linha 285).

```ts
@ApiTags("dashboard-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("dashboard-runtime")
@Post("launchers/:id/levels/:level/components/:component/export")
exportTable(@Param("id", ParseUUIDPipe) id: string, @Param("level") level: string, @Param("component") component: string, @Body() dto: DashboardExportDto, @Req() req: Request)
```

## GET /api/dashboard-runtime/launchers/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `definition` (linha 295).

```ts
@ApiTags("dashboard-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("dashboard-runtime")
@Get("launchers/:id")
definition(@Param("id", ParseUUIDPipe) id: string, @Req() req: Request)
```

## GET /api/dashboard-runtime/launchers/:id/parameters/:name/options-page

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `optionsPage` (linha 301).

```ts
@ApiTags("dashboard-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("dashboard-runtime")
@Get("launchers/:id/parameters/:name/options-page")
optionsPage(@Param("id", ParseUUIDPipe) id: string, @Param("name") name: string, @Query("search") search: string = "", @Query("offset") offset: string = "0", @Query("limit") limit: string = "100", @Req() req: Request)
```

## POST /api/dashboard-runtime/launchers/:id/parameters/:name/options-selected

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `selectedOptions` (linha 319).

```ts
@ApiTags("dashboard-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("dashboard-runtime")
@Post("launchers/:id/parameters/:name/options-selected")
selectedOptions(@Param("id", ParseUUIDPipe) id: string, @Param("name") name: string, @Body("values") values: unknown, @Req() req: Request)
```

## GET /api/dashboard-runtime/launchers/:id/parameters/:name/options

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `options` (linha 327).

```ts
@ApiTags("dashboard-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("dashboard-runtime")
@Get("launchers/:id/parameters/:name/options")
options(@Param("id", ParseUUIDPipe) id: string, @Param("name") name: string, @Req() req: Request)
```

## POST /api/dashboard-runtime/launchers/:id/levels/:level/components/:component/execute

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `execute` (linha 334).

```ts
@ApiTags("dashboard-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("dashboard-runtime")
@Post("launchers/:id/levels/:level/components/:component/execute")
execute(@Param("id", ParseUUIDPipe) id: string, @Param("level") level: string, @Param("component") component: string, @Body() dto: ExecuteDashboardDto, @Req() req: Request)
```
