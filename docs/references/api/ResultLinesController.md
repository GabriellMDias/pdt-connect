# ResultLinesController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/result-lines/result-lines.controller.ts)

## GET /api/dre/result-lines/recBruta/details

Consultar detalhes da receita bruta

Handler: `getRecBrutaDetails` (linha 32).

```ts
@Controller('dre/result-lines')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Get('recBruta/details')
@Permissions('dre:consultar')
@ApiOperation({
    summary: 'Consultar detalhes da receita bruta',
    description: 'Rota fixa compatível com o caminho parametrizado para recBruta.',
  })
@ApiOkResponse({ type: ResultLineDetailsEntity })
getRecBrutaDetails(@Query(new ValidationPipe({ transform: true }))
    dto: GetRecBrutaDetailsQueryDto)
```

## GET /api/dre/result-lines/:lineId/details

Consultar detalhes contábeis ou operacionais de uma linha

Handler: `getLineDetails` (linha 46).

```ts
@Controller('dre/result-lines')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Get(':lineId/details')
@Permissions('dre:consultar')
@ApiOperation({
    summary: 'Consultar detalhes contábeis ou operacionais de uma linha',
    description: 'Seleciona a fonte por loja e competência, com detalhe contábil para as linhas de despesa suportadas.',
  })
@ApiParam({ name: 'lineId', type: String, example: 'recCom' })
@ApiOkResponse({ type: ResultLineDetailsEntity })
getLineDetails(@Param('lineId') lineId: string, @Query(new ValidationPipe({ transform: true }))
    dto: GetRecBrutaDetailsQueryDto)
```
