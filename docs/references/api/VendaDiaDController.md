# VendaDiaDController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/venda-dia-d/venda-dia-d.controller.ts)

## GET /api/venda-dia-d

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getVendaDiaD` (linha 16).

```ts
@Controller("venda-dia-d")
@ApiTags("venda-dia-d")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get()
@Permissions("venda-dia-d:consultar")
@ApiOkResponse({ type: Object, isArray: true })
@ApiQuery({ name: "storeId", required: true, type: Number, isArray: true, style: "form", explode: true, example: [1, 5] })
@ApiQuery({ name: "initialDate", required: true, type: String, example: "2026-01-01" })
@ApiQuery({ name: "finalDate", required: true, type: String, example: "2026-01-31" })
@ApiQuery({ name: "viewType", required: true, enum: VendaDiaDViewType, enumName: "VendaDiaDViewType" })
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
getVendaDiaD(@Query() dto: VendaDiaDQueryDto, @Req() req: any)
```
