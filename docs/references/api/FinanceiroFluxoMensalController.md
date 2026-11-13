# FinanceiroFluxoMensalController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/financeiro/fluxo-mensal/fluxo-mensal.controller.ts)

## GET /api/financeiro/fluxo-mensal

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getFluxoMensal` (linha 31).

```ts
@Controller("financeiro/fluxo-mensal")
@ApiTags("financeiro")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get()
@Permissions("fluxo-mensal:consultar")
@ApiOkResponse({ type: Object })
@ApiQuery({
    name: "storeIds",
    required: false,
    type: String,
    example: "1,2,3",
    description: "IDs das lojas separados por virgula.",
  })
@ApiQuery({
    name: "storeId",
    required: false,
    type: Number,
    example: 1,
    deprecated: true,
    description: "Parametro legado para consulta de uma unica loja.",
  })
@ApiQuery({
    name: "initialDate",
    required: true,
    type: String,
    example: "2026-02-04",
  })
@ApiQuery({
    name: "finalDate",
    required: true,
    type: String,
    example: "2026-02-19",
  })
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
getFluxoMensal(@Query() dto: FluxoMensalQueryDto, @Req() req: any)
```
