# CurvaAbcController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/curva-abc/curva-abc.controller.ts)

## GET /api/curva-abc

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getCurvaAbc` (linha 29).

```ts
@Controller("curva-abc")
@ApiTags("curva-abc")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get()
@Permissions("curva-abc:consultar")
@ApiOkResponse({ type: Object, isArray: true })
@ApiQuery({
    name: "storeId",
    required: true,
    type: Number,
    isArray: true,
    style: "form",
    explode: true,
    example: [1, 5],
  })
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
    name: "mercadologicoPair",
    required: false,
    type: String,
    isArray: true,
    style: "form",
    explode: true,
    example: ["1:1", "2:5"],
  })
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
getCurvaAbc(@Query() dto: CurvaAbcQueryDto, @Req() req: any)
```
