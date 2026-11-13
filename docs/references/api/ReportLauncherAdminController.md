# ReportLauncherAdminController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/report-builder/report-launcher-admin.controller.ts)

## GET /api/reports/:reportId/launchers

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `list` (linha 30).

```ts
@ApiTags("report-launchers")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions("reports:manter")
@Controller("reports/:reportId/launchers")
@Get()
list(@Param("reportId", ParseUUIDPipe) reportId: string)
```

## POST /api/reports/:reportId/launchers

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 35).

```ts
@ApiTags("report-launchers")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions("reports:manter")
@Controller("reports/:reportId/launchers")
@Post()
create(@Param("reportId", ParseUUIDPipe) reportId: string, @Body() dto: CreateReportLauncherDto)
```

## PATCH /api/reports/:reportId/launchers/:launcherId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 43).

```ts
@ApiTags("report-launchers")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions("reports:manter")
@Controller("reports/:reportId/launchers")
@Patch(":launcherId")
update(@Param("reportId", ParseUUIDPipe) reportId: string, @Param("launcherId", ParseUUIDPipe) launcherId: string, @Body() dto: UpdateReportLauncherDto)
```

## DELETE /api/reports/:reportId/launchers/:launcherId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 52).

```ts
@ApiTags("report-launchers")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions("reports:manter")
@Controller("reports/:reportId/launchers")
@Delete(":launcherId")
remove(@Param("reportId", ParseUUIDPipe) reportId: string, @Param("launcherId", ParseUUIDPipe) launcherId: string)
```
