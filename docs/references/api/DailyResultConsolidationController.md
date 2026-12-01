# DailyResultConsolidationController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/daily-result-consolidation/daily-result-consolidation.controller.ts)

## POST /api/dre/consolidation/dry-run

Simular consolidação mensal do Resultado Diário

Handler: `dryRun` (linha 56).

```ts
@Controller('dre/consolidation')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@ApiExtraModels(DailyResultConfigErrorEntity, FiscalConsolidationErrorEntity)
@ApiBadRequestResponse({
  schema: {
    oneOf: [
      { $ref: getSchemaPath(DailyResultConfigErrorEntity) },
      { $ref: getSchemaPath(FiscalConsolidationErrorEntity) },
    ],
  },
})
@Post('dry-run')
@Permissions('dre:consolidar')
@ApiBody({ type: DailyResultConsolidationDryRunDto })
@ApiOperation({ summary: 'Simular consolidação mensal do Resultado Diário' })
@ApiCreatedResponse({ type: DailyResultConsolidationPreviewEntity })
dryRun(@Body(new ValidationPipe({ transform: true }))
    dto: DailyResultConsolidationDryRunDto)
```

## POST /api/dre/consolidation/confirm

Recalcular e confirmar consolidação mensal

Handler: `confirm` (linha 68).

```ts
@Controller('dre/consolidation')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
@ApiExtraModels(DailyResultConfigErrorEntity, FiscalConsolidationErrorEntity)
@ApiBadRequestResponse({
  schema: {
    oneOf: [
      { $ref: getSchemaPath(DailyResultConfigErrorEntity) },
      { $ref: getSchemaPath(FiscalConsolidationErrorEntity) },
    ],
  },
})
@Post('confirm')
@HttpCode(200)
@Permissions('dre:consolidar')
@ApiBody({ type: DailyResultConsolidationConfirmDto })
@ApiOperation({
    summary: 'Recalcular e confirmar consolidação mensal',
    description: 'Grava valores mensais e situação explícita na mesma transação.',
  })
@ApiOkResponse({ type: DailyResultConsolidationReceiptEntity })
confirm(@Body(new ValidationPipe({ transform: true }))
    dto: DailyResultConsolidationConfirmDto, @Req() req: any)
```
