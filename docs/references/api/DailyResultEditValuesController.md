# DailyResultEditValuesController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/daily-result-edit-values/daily-result-edit-values.controller.ts)

## GET /api/dre/daily-result-edit-values

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findEditableValues` (linha 32).

```ts
@Controller('dre/daily-result-edit-values')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Get()
@Permissions('dre:consultar')
@ApiQuery({ name: 'month', required: true, example: '2026-05' })
@ApiQuery({ name: 'storeId', required: true, type: Number, example: 1 })
@ApiOkResponse({ description: 'Daily result editable values for one month and store' })
findEditableValues(@Query(new ValidationPipe({ transform: true }))
    dto: GetDailyResultEditValuesQueryDto)
```

## PUT /api/dre/daily-result-edit-values

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateEditableValues` (linha 44).

```ts
@Controller('dre/daily-result-edit-values')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@Put()
@Permissions('dre:consolidar')
@ApiBody({ type: UpdateDailyResultEditValuesDto })
@ApiOkResponse({ description: 'Manual direct-field edits saved to MonthlyResult' })
updateEditableValues(@Body(new ValidationPipe({ transform: true }))
    dto: UpdateDailyResultEditValuesDto, @Req() req: any)
```
