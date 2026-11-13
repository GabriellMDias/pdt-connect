# ReportEmailSchedulesController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/code-jobs/report-email-schedules.controller.ts)

## GET /api/report-email-schedules

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `list` (linha 37).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Get()
@Permissions("codeJobs:consultar")
list(@Req() request: Request)
```

## GET /api/report-email-schedules/metadata/reports

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `reports` (linha 43).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Get("metadata/reports")
@Permissions("codeJobs:editar", "reports:consultar")
reports(@Req() request: Request)
```

## GET /api/report-email-schedules/metadata/recipients

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `recipients` (linha 49).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Get("metadata/recipients")
@Permissions("codeJobs:editar")
recipients()
```

## GET /api/report-email-schedules/metadata/reports/:reportId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `definition` (linha 55).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Get("metadata/reports/:reportId")
@Permissions("codeJobs:editar", "reports:consultar")
definition(@Param("reportId", ParseUUIDPipe) reportId: string, @Req() request: Request)
```

## GET /api/report-email-schedules/metadata/reports/:reportId/parameters/:parameterName/options

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `options` (linha 64).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Get("metadata/reports/:reportId/parameters/:parameterName/options")
@Permissions("codeJobs:editar", "reports:consultar")
options(@Param("reportId", ParseUUIDPipe) reportId: string, @Param("parameterName") parameterName: string, @Query("search") search: string | undefined, @Req() request: Request)
```

## POST /api/report-email-schedules/preview-email

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `preview` (linha 80).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Post("preview-email")
@Permissions("codeJobs:editar", "reports:consultar")
preview(@Body() dto: PreviewReportEmailDto, @Req() request: Request)
```

## GET /api/report-email-schedules/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `get` (linha 86).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Get(":id")
@Permissions("codeJobs:consultar")
get(@Param("id", ParseUUIDPipe) id: string, @Req() request: Request)
```

## POST /api/report-email-schedules

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 92).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Post()
@Permissions("codeJobs:editar", "reports:consultar")
create(@Body() dto: CreateReportEmailScheduleDto, @Req() request: Request)
```

## PATCH /api/report-email-schedules/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 98).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Patch(":id")
@Permissions("codeJobs:editar", "reports:consultar")
update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateReportEmailScheduleDto, @Req() request: Request)
```

## DELETE /api/report-email-schedules/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 108).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Delete(":id")
@Permissions("codeJobs:editar", "reports:consultar")
remove(@Param("id", ParseUUIDPipe) id: string, @Req() request: Request)
```

## POST /api/report-email-schedules/:id/run-now

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `runNow` (linha 114).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Post(":id/run-now")
@Permissions("codeJobs:executar", "reports:consultar")
runNow(@Param("id", ParseUUIDPipe) id: string, @Req() request: Request)
```

## GET /api/report-email-schedules/:id/deliveries

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `deliveries` (linha 124).

```ts
@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
@Get(":id/deliveries")
@Permissions("codeJobs:consultar")
deliveries(@Param("id", ParseUUIDPipe) id: string, @Req() request: Request)
```
