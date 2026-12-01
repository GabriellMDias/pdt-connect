# ReportRuntimeController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/report-builder/report-runtime.controller.ts)

## GET /api/report-runtime/launchers/:launcherId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `launcherDefinition` (linha 32).

```ts
@ApiTags("report-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("report-runtime")
@Get("launchers/:launcherId")
launcherDefinition(@Param("launcherId", ParseUUIDPipe) launcherId: string, @Req() request: Request)
```

## GET /api/report-runtime/launchers/:launcherId/parameters/:parameterName/options

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `launcherOptions` (linha 40).

```ts
@ApiTags("report-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("report-runtime")
@Get("launchers/:launcherId/parameters/:parameterName/options")
launcherOptions(@Param("launcherId", ParseUUIDPipe) launcherId: string, @Param("parameterName") parameterName: string, @Query("search") search: string | undefined, @Req() request: Request)
```

## POST /api/report-runtime/launchers/:launcherId/preview

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `launcherPreview` (linha 55).

```ts
@ApiTags("report-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("report-runtime")
@Post("launchers/:launcherId/preview")
launcherPreview(@Param("launcherId", ParseUUIDPipe) launcherId: string, @Body() dto: ExecuteReportDto, @Req() request: Request)
```

## POST /api/report-runtime/launchers/:launcherId/pdf

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `launcherPdf` (linha 71).

```ts
@ApiTags("report-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("report-runtime")
@Post("launchers/:launcherId/pdf")
launcherPdf(@Param("launcherId", ParseUUIDPipe) launcherId: string, @Body() dto: ExecuteReportDto, @Req() request: Request, @Res({ passthrough: true }) response: Response)
```
