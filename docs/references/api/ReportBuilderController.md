# ReportBuilderController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/report-builder/report-builder.controller.ts)

## GET /api/reports

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `list` (linha 51).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Get()
@PermissionsAny("reports:consultar", "reports:manter")
list()
```

## POST /api/reports

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 54).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Post()
@Permissions("reports:manter")
create(@Body() dto: CreateReportDto)
```

## GET /api/reports/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `get` (linha 57).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Get(":id")
@PermissionsAny("reports:consultar", "reports:manter")
get(@Param("id", ParseUUIDPipe) id: string)
```

## PATCH /api/reports/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 62).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Patch(":id")
@Permissions("reports:manter")
update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateReportDto)
```

## DELETE /api/reports/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 68).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Delete(":id")
@Permissions("reports:manter")
remove(@Param("id", ParseUUIDPipe) id: string)
```

## GET /api/reports/:id/executions

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `executions` (linha 73).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Get(":id/executions")
@PermissionsAny("reports:consultar", "reports:manter")
executions(@Param("id", ParseUUIDPipe) id: string)
```

## GET /api/reports/:id/draft

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `draft` (linha 78).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Get(":id/draft")
@Permissions("reports:manter")
draft(@Param("id", ParseUUIDPipe) id: string)
```

## PATCH /api/reports/:id/draft

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `save` (linha 83).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Patch(":id/draft")
@Permissions("reports:manter")
save(@Param("id", ParseUUIDPipe) id: string, @Body() dto: SaveDraftDto)
```

## POST /api/reports/:id/publish

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `publish` (linha 89).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Post(":id/publish")
@Permissions("reports:publicar")
publish(@Param("id", ParseUUIDPipe) id: string, @Body() dto: PublishReportDto = {})
```

## POST /api/reports/:id/draft/preview

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `previewDraft` (linha 96).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Post(":id/draft/preview")
@Permissions("reports:manter")
previewDraft(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ExecuteReportDto, @Req() request: Request)
```

## GET /api/reports/:id/draft/parameters/:parameterName/options

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `draftParameterOptions` (linha 113).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Get(":id/draft/parameters/:parameterName/options")
@Permissions("reports:manter")
draftParameterOptions(@Param("id", ParseUUIDPipe) id: string, @Param("parameterName") parameterName: string, @Query("search") search: string | undefined, @Req() request: Request)
```

## POST /api/reports/:id/draft/pdf

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `pdfDraft` (linha 129).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Post(":id/draft/pdf")
@Permissions("reports:manter")
pdfDraft(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ExecuteReportDto, @Req() request: Request, @Res({ passthrough: true }) response: Response)
```

## POST /api/reports/:id/query/validate

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `validateQuery` (linha 153).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Post(":id/query/validate")
@Permissions("reports:manter")
validateQuery(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ReportQueryDto)
```

## POST /api/reports/:id/query/fields

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `fields` (linha 163).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Post(":id/query/fields")
@Permissions("reports:manter")
fields(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ReportQueryDto)
```

## POST /api/reports/:id/query/sample

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `sample` (linha 187).

```ts
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
@Post(":id/query/sample")
@Permissions("reports:manter")
sample(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ReportQueryDto)
```
