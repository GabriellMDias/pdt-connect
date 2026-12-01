# ControleQuebrasController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/controle-quebras/controle-quebras.controller.ts)

## GET /api/controle-quebras

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getControleQuebras` (linha 31).

```ts
@Controller("controle-quebras")
@ApiTags("controle-quebras")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get()
@Permissions("controle-quebras:consultar")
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
    name: "mercadologicoPair",
    required: false,
    type: String,
    isArray: true,
    style: "form",
    explode: true,
    example: ["1:1", "2:5"],
  })
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
getControleQuebras(@Query() dto: ControleQuebrasQueryDto, @Req() req: any)
```
