# RupturaController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/ruptura/ruptura.controller.ts)

## POST /api/ruptura/atualizar-prateleira

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `atualizarPrateleiras` (linha 16).

```ts
@Controller("ruptura")
@ApiTags("ruptura")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Post("atualizar-prateleira")
@Permissions("ruptura:atualizar-prateleira")
atualizarPrateleiras(@Body(new ValidationPipe({ transform: true }))
    dto: AtualizarPrateleiraQueryDto)
```
