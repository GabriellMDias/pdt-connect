# ResultLinesController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/result-lines/result-lines.controller.ts)

## GET /api/dre/result-lines/recBruta/details

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getRecBrutaDetails` (linha 16).

```ts
@Controller('dre/result-lines')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get('recBruta/details')
@Permissions('dre:consultar')
@ApiQuery({ name: 'initialDate', required: true, example: '2026-03-01' })
@ApiQuery({ name: 'finalDate', required: true, example: '2026-03-31' })
@ApiQuery({ name: 'storeIds', required: false, example: '1,5' })
@ApiQuery({ name: 'storeId', required: false, example: '1,5' })
@ApiQuery({ name: 'costCenterIds', required: false, example: '3,8,9' })
@ApiQuery({ name: 'costCenterId', required: false, example: '3,8,9' })
@ApiOkResponse({ description: 'Detalhamento controlado da linha recBruta' })
getRecBrutaDetails(@Query(new ValidationPipe({ transform: true }))
    dto: GetRecBrutaDetailsQueryDto)
```

## GET /api/dre/result-lines/:lineId/details

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getLineDetails` (linha 32).

```ts
@Controller('dre/result-lines')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get(':lineId/details')
@Permissions('dre:consultar')
@ApiQuery({ name: 'initialDate', required: true, example: '2026-03-01' })
@ApiQuery({ name: 'finalDate', required: true, example: '2026-03-31' })
@ApiQuery({ name: 'storeIds', required: false, example: '1,5' })
@ApiQuery({ name: 'storeId', required: false, example: '1,5' })
@ApiQuery({ name: 'costCenterIds', required: false, example: '3,8,9' })
@ApiQuery({ name: 'costCenterId', required: false, example: '3,8,9' })
@ApiOkResponse({ description: 'Detalhamento controlado de linha do Resultado Diario' })
getLineDetails(@Param('lineId') lineId: string, @Query(new ValidationPipe({ transform: true }))
    dto: GetRecBrutaDetailsQueryDto)
```
