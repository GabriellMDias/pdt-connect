# CostCenterComparativeController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/cost-center-comparative/cost-center-comparative.controller.ts)

## GET /api/cost-center-comparative

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getStoresSales` (linha 18).

```ts
@Controller('cost-center-comparative')
@ApiTags('cost-center-comparative')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(CostCenterComparativeEntity)
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5] })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26' })
@ApiQuery({name: 'mode', required: true, enum: CompareMode, enumName: 'CompareMode'})
@Get('')
@Permissions("cost-center-comparative:consultar")
@ApiOkResponse({ type: CostCenterComparativeEntity, isArray: true })
getStoresSales(@Query(new ValidationPipe({ transform: true })) dto: CostCenterComparativeQueryDto)
```
