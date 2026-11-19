# MonthlyResultConsolidationsController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/monthly-result-consolidations/monthly-result-consolidations.controller.ts)

## GET /api/dre/monthly-result-consolidations

Consultar situação mensal das lojas

Handler: `findStatuses` (linha 46).

```ts
@Controller('dre/monthly-result-consolidations')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Get()
@Permissions('dre:consultar')
@ApiOperation({ summary: 'Consultar situação mensal das lojas' })
@ApiOkResponse({ type: [MonthlyResultConsolidationStatusEntity] })
findStatuses(@Query(new ValidationPipe({ transform: true }))
    dto: GetMonthlyResultConsolidationsQueryDto)
```

## POST /api/dre/monthly-result-consolidations/reverse

Estornar a situação da consolidação mensal

Handler: `reverse` (linha 57).

```ts
@Controller('dre/monthly-result-consolidations')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@Post('reverse')
@HttpCode(200)
@Permissions('dre:consolidar')
@ApiBody({ type: ReverseMonthlyResultConsolidationDto })
@ApiOperation({
    summary: 'Estornar a situação da consolidação mensal',
    description: 'Preserva os valores mensais e registra o responsável pelo estorno.',
  })
@ApiOkResponse({ type: MonthlyResultConsolidationReversalEntity })
reverse(@Body(new ValidationPipe({ transform: true }))
    dto: ReverseMonthlyResultConsolidationDto, @Req() req: any)
```
