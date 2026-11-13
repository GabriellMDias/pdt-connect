# ConsumoController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/consumo/consumo.controller.ts)

## GET /api/stock/consumption/types

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listTypes` (linha 40).

```ts
@Controller('stock/consumption')
@ApiTags('stock-consumption')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
@ApiBearerAuth()
@Get('types')
@Permissions(STOCK_CONSUMPTION_VIEW_PERMISSION)
@ApiOkResponse({ description: 'Tipos de consumo ativos do VRMaster.' })
listTypes(@Query() dto: ListConsumptionTypesQueryDto)
```

## GET /api/stock/consumption/products

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listProducts` (linha 47).

```ts
@Controller('stock/consumption')
@ApiTags('stock-consumption')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
@ApiBearerAuth()
@Get('products')
@Permissions(STOCK_CONSUMPTION_VIEW_PERMISSION)
@ApiOkResponse({ description: 'Produtos do VRMaster para lookup.' })
listProducts(@Query() dto: ListConsumptionProductsQueryDto)
```

## GET /api/stock/consumption

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listConsumptions` (linha 54).

```ts
@Controller('stock/consumption')
@ApiTags('stock-consumption')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
@ApiBearerAuth()
@Get()
@Permissions(STOCK_CONSUMPTION_VIEW_PERMISSION)
@ApiOkResponse({ description: 'Lancamentos de consumo estornaveis.' })
listConsumptions(@Query() dto: ListConsumptionsQueryDto, @Req() req: any)
```

## POST /api/stock/consumption/reverse

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `reverse` (linha 62).

```ts
@Controller('stock/consumption')
@ApiTags('stock-consumption')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
@ApiBearerAuth()
@Post('reverse')
@HttpCode(200)
@Permissions(STOCK_CONSUMPTION_REVERSE_PERMISSION)
@ApiBody({ type: ReverseConsumptionsDto })
@ApiOkResponse({ description: 'Resultado do processamento parcial de estorno.' })
reverse(@Body() dto: ReverseConsumptionsDto, @Req() req: any)
```
