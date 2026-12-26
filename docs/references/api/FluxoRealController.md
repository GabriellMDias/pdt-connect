# FluxoRealController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/financeiro/fluxo-real/fluxo-real.controller.ts)

## GET /api/financeiro/fluxo-real

Consultar o Fluxo de Caixa Real

Handler: `getFluxoReal` (linha 27).

```ts
@Controller("financeiro/fluxo-real")
@ApiTags("financeiro")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get()
@Header("Cache-Control", "private, no-store")
@Permissions("fluxo-real:consultar")
@ApiOperation({
    summary: "Consultar o Fluxo de Caixa Real",
    description:
      "Requer fluxo-real:consultar em todas as lojas. Período inclusivo de até 93 dias, até hoje em São Paulo. Valores em centavos inteiros.",
  })
@ApiOkResponse({ type: FluxoRealResponse })
@ApiBadRequestResponse({ type: PermissionErrorEntity })
@ApiUnauthorizedResponse({ type: PermissionErrorEntity })
@ApiForbiddenResponse({ type: PermissionErrorEntity })
@ApiInternalServerErrorResponse({ type: PermissionErrorEntity })
getFluxoReal(@Query() filters: FluxoRealQueryDto, @Req() req: { user: { id: number } })
```
