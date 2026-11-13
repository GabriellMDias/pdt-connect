# DreController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/dre/dre.controller.ts)

## GET /api/dre/store-sales

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getStoresSales` (linha 34).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5] })
@ApiQuery({ name: 'costCenterId', required: false, type: Number, isArray: true, style: 'form', explode: true, example: [3] })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26' })
@Get('store-sales')
@Permissions("dre:consultar")
@ApiOkResponse({ type: StoreSalesEntity, isArray: true })
getStoresSales(@Query(new ValidationPipe({ transform: true })) dto: GetStoresSalesQueryDto)
```

## GET /api/dre/cost-center-sales

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getCostCenterSales` (linha 47).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5] })
@ApiQuery({ name: 'costCenterId', required: false, type: Number, isArray: true, style: 'form', explode: true, example: [3] })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26' })
@Get('cost-center-sales')
@Permissions("dre:consultar")
@ApiOkResponse({ type: CostCenterSaleEntity, isArray: true })
getCostCenterSales(@Query(new ValidationPipe({ transform: true })) dto: GetCostCenterSalesQueryDto)
```

## GET /api/dre/coupon-return

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getCouponReturn` (linha 61).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5] })
@ApiQuery({ name: 'costCenterId', required: false, type: Number, isArray: true, style: 'form', explode: true, example: [3] })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26' })
@Get('coupon-return')
@Permissions("dre:consultar")
@ApiOkResponse({ type: CouponReturnEntity, isArray: true })
getCouponReturn(@Query(new ValidationPipe({ transform: true })) dto: GetCouponReturnQueryDto)
```

## GET /api/dre/packaging-cost

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getPackagingCost` (linha 74).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5] })
@ApiQuery({ name: 'costCenterId', required: false, type: Number, isArray: true, style: 'form', explode: true, example: [3] })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26' })
@Get('packaging-cost')
@Permissions("dre:consultar")
@ApiOkResponse({ type: PackagingCostEntity, isArray: true })
getPackagingCost(@Query(new ValidationPipe({ transform: true })) dto: GetPackagingCostQueryDto)
```

## GET /api/dre/loss-and-consumption

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getLossAndConsumption` (linha 87).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5] })
@ApiQuery({ name: 'costCenterId', required: false, type: Number, isArray: true, style: 'form', explode: true, example: [3] })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26' })
@ApiQuery({ name: 'considerNegativeValues', required: false, type: Boolean, example: true })
@Get('loss-and-consumption')
@Permissions("dre:consultar")
@ApiOkResponse({ type: LossAndComsumptionEntity, isArray: true })
getLossAndConsumption(@Query(new ValidationPipe({ transform: true })) dto: GetLossAndConsumptionQueryDto)
```

## GET /api/dre/commercial-revenue

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getCommercialRevenue` (linha 101).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5] })
@ApiQuery({ name: 'costCenterId', required: false, type: Number, isArray: true, style: 'form', explode: true, example: [3] })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26' })
@Get('commercial-revenue')
@Permissions("dre:consultar")
@ApiOkResponse({ type: CommercialRevenueEntity, isArray: true })
getCommercialRevenue(@Query(new ValidationPipe({ transform: true })) dto: GetCommercialRevenueQueryDto)
```

## GET /api/dre/consolidated-dre

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getConsolidatedDre` (linha 114).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5] })
@ApiQuery({ name: 'costCenterId', required: false, type: Number, isArray: true, style: 'form', explode: true, example: [3] })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26' })
@Get('consolidated-dre')
@Permissions("dre:consultar")
@ApiOkResponse({ type: DreByCostCenterEntity, isArray: true })
getConsolidatedDre(@Query(new ValidationPipe({ transform: true })) dto: GetConsolidatedDreQueryDto)
```

## GET /api/dre/not-consolidated-dre

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getNotConsolidatedDre` (linha 144).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5] })
@ApiQuery({ name: 'costCenterId', required: false, type: Number, isArray: true, style: 'form', explode: true, example: [3] })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26' })
@Get('not-consolidated-dre')
@Permissions("dre:consultar")
@ApiOkResponse({
    schema: { type: 'array', items: { $ref: getSchemaPath(DreByCostCenterEntity) } },
  })
getNotConsolidatedDre(@Query(new ValidationPipe({ transform: true })) dto: GetNotConsolidatedDreQueryDto)
```

## GET /api/dre/unified

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getUnified` (linha 159).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@ApiQuery({ name: 'storeId', required: true, type: Number, isArray: true, style: 'form', explode: true, example: [1, 2, 5] })
@ApiQuery({ name: 'costCenterId', required: false, type: Number, isArray: true, style: 'form', explode: true, example: [3] })
@ApiQuery({ name: 'initialDate', required: true, type: String, example: '2025-05-01' })
@ApiQuery({ name: 'finalDate', required: true, type: String, example: '2025-10-26' })
@Get('unified')
@Permissions("dre:consultar")
@ApiOkResponse({
    schema: { type: 'array', items: { $ref: getSchemaPath(DreByCostCenterEntity) } },
  })
getUnified(@Query(new ValidationPipe({ transform: true })) dto: GetNotConsolidatedDreQueryDto)
```

## POST /api/dre

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 174).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@Post()
@Permissions("dre:consolidar")
@ApiCreatedResponse({type: MonthlyResultEntity, isArray: true})
@ApiBody({ type: [CreateMonthlyResultDto] })
create(@Body() createMonthlyResultDto: CreateMonthlyResultDto[])
```

## GET /api/dre

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findAll` (linha 182).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@Get()
@Permissions("dre:consultar")
@ApiOkResponse({type: MonthlyResultEntity, isArray: true})
findAll()
```

## GET /api/dre/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findOne` (linha 189).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@Get(':id')
@Permissions("dre:consultar")
@ApiOkResponse({type: MonthlyResultEntity})
findOne(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/dre/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 202).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@Patch(':id')
@Permissions("dre:consolidar")
@ApiCreatedResponse({type: MonthlyResultEntity})
update(@Param('id', ParseIntPipe) id: number, @Body() updateMonthlyResultDto: UpdateMonthlyResultDto)
```

## DELETE /api/dre/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 209).

```ts
@Controller('dre')
@ApiTags('dre')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(DreByCostCenterEntity, DreEntity, StoreSalesEntity, CostCenterSaleEntity, CouponReturnEntity, PackagingCostEntity, LossAndComsumptionEntity, CommercialRevenueEntity, MonthlyResultEntity, DreByCostCenterEntity, DreEntity)
@Delete(':id')
@Permissions("dre:consolidar")
@ApiOkResponse({type: MonthlyResultEntity})
remove(@Param('id', ParseIntPipe) id: number)
```
