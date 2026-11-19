# DailyResultEditValuesController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/daily-result-edit-values/daily-result-edit-values.controller.ts)

## GET /api/dre/daily-result-edit-values

Consultar valores mensais editáveis por loja e competência

Handler: `findEditableValues` (linha 43).

```ts
@Controller('dre/daily-result-edit-values')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Get()
@Permissions('dre:consultar')
@ApiOperation({ summary: 'Consultar valores mensais editáveis por loja e competência' })
@ApiQuery({ name: 'month', schema: { type: 'string', pattern: '^\\d{4}-\\d{2}(-\\d{2})?$', example: '2026-05' } })
@ApiQuery({ name: 'storeId', schema: { type: 'integer', minimum: 0, example: 1 } })
@ApiOkResponse({ type: DailyResultEditableValuesEntity })
findEditableValues(@Query(new ValidationPipe({ transform: true }))
    dto: GetDailyResultEditValuesQueryDto)
```

## PUT /api/dre/daily-result-edit-values

Salvar ajustes manuais e registrar auditoria do resultado mensal

Handler: `updateEditableValues` (linha 56).

```ts
@Controller('dre/daily-result-edit-values')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Put()
@Permissions('dre:consolidar')
@ApiOperation({
    summary: 'Salvar ajustes manuais e registrar auditoria do resultado mensal',
    description: 'Grava os valores e a trilha de alterações na mesma transação.',
  })
@ApiBody({ type: UpdateDailyResultEditValuesDto })
@ApiOkResponse({ type: DailyResultEditReceiptEntity })
updateEditableValues(@Body(new ValidationPipe({ transform: true }))
    dto: UpdateDailyResultEditValuesDto, @Req() req: any)
```
