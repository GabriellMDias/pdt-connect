# CostCenterComparativeController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/cost-center-comparative/cost-center-comparative.controller.ts)

## GET /api/cost-center-comparative

Comparar vendas por centro de custo e departamento entre três períodos

Handler: `getStoresSales` (linha 23).

```ts
@Controller('cost-center-comparative')
@ApiTags('cost-center-comparative')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(CostCenterComparativeEntity)
@ApiOperation({
      summary: 'Comparar vendas por centro de custo e departamento entre três períodos',
      description: 'Requer cost-center-comparative:consultar. As lojas são selecionadas pela query. Os modos range e month definem os períodos e a projeção.',
    })
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5],
      description: 'IDs de loja repetidos ou separados por vírgula. A API atual verifica a permissão global de consulta.' })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01',
      description: 'Data inicial YYYY-MM-DD. No modo month, seleciona o mês completo.' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26',
      description: 'Data final YYYY-MM-DD, inclusiva no modo range. Obrigatória também no modo month.' })
@ApiQuery({name: 'mode', required: true, enum: CompareMode, enumName: 'CompareMode'})
@Get('')
@Permissions("cost-center-comparative:consultar")
@ApiOkResponse({ type: CostCenterComparativeEntity, isArray: true })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
getStoresSales(@Query(new ValidationPipe({ transform: true })) dto: CostCenterComparativeQueryDto)
```
