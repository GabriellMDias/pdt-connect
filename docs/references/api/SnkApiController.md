# SnkApiController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/snk-api/snk-api.controller.ts)

## POST /api/snk-api/execute-query

Executar SQL no Sankhya e retornar linhas e objetos convertidos

Handler: `executeQuery` (linha 15).

```ts
@Controller('snk-api')
@ApiTags('snk-api')
@Post('execute-query')
@ApiOperation({
    summary: 'Executar SQL no Sankhya e retornar linhas e objetos convertidos',
    description: 'A API atual aceita chamadas sem JWT. Encaminha o SQL ao provedor com as credenciais globais da integração.',
  })
@ApiCreatedResponse({ schema: snkQueryResponseSchema })
@ApiBadRequestResponse({ schema: snkQueryErrorSchema })
@ApiUnauthorizedResponse({ schema: snkQueryErrorSchema, description: 'Login da integração recusado pelo Sankhya.' })
@ApiNotFoundResponse({ schema: snkQueryErrorSchema, description: 'Definição ou valor de parâmetro ausente.' })
@ApiInternalServerErrorResponse({ schema: snkQueryErrorSchema })
executeQuery(@Body() dto: ExecuteQueryDto)
```
