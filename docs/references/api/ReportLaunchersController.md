# ReportLaunchersController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/report-builder/report-launchers.controller.ts)

## GET /api/report-launchers/menu

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `menu` (linha 14).

```ts
@ApiTags("report-launchers")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("report-launchers")
@Get("menu")
menu(@Req() request: Request)
```
