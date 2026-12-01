# VendaDiariaCentroCustoController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/venda-diaria-centro-custo/venda-diaria-centro-custo.controller.ts)

## GET /api/venda-diaria-centro-custo

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getVendaDiariaCentroCusto` (linha 31).

```ts
@Controller("venda-diaria-centro-custo")
@ApiTags("venda-diaria-centro-custo")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get()
@Permissions("venda-diaria-centro-custo:consultar")
@ApiOkResponse({ type: Object, isArray: true })
@ApiQuery({
    name: "initialDate",
    required: true,
    type: String,
    example: "2026-01-01",
  })
@ApiQuery({
    name: "finalDate",
    required: true,
    type: String,
    example: "2026-01-31",
  })
@ApiQuery({
    name: "storeIds",
    required: false,
    type: Number,
    isArray: true,
    style: "form",
    explode: true,
    example: [1, 5],
  })
@ApiQuery({
    name: "costCenterIds",
    required: false,
    type: Number,
    isArray: true,
    style: "form",
    explode: true,
    example: [3, 8],
  })
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
getVendaDiariaCentroCusto(@Query() dto: VendaDiariaCentroCustoQueryDto, @Req() req: any)
```
