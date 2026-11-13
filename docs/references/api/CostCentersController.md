# CostCentersController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/cost-centers/cost-centers.controller.ts)

## POST /api/cost-centers

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `createCostCenter` (linha 22).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post()
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiCreatedResponse({type: CostCenterEntity})
createCostCenter(@Body() createCostCenterDto: CreateCostCenterDto)
```

## GET /api/cost-centers

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findAllCostCenters` (linha 30).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Get()
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiOkResponse({type: CostCenterEntity, isArray: true})
findAllCostCenters()
```

## PATCH /api/cost-centers/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateCostCenter` (linha 38).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Patch(':id')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiCreatedResponse({type: CostCenterEntity})
updateCostCenter(@Param('id', ParseIntPipe) id: number, @Body() updateCostCenterDto: UpdateCostCenterDto)
```

## DELETE /api/cost-centers/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `removeCostCenter` (linha 46).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Delete(':id')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiOkResponse({type: CostCenterEntity})
removeCostCenter(@Param('id', ParseIntPipe) id: number)
```

## POST /api/cost-centers/get-cost-center-vr

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getCostCenterFromVR` (linha 54).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('get-cost-center-vr')
@ApiOkResponse({type: CostCenterVrEntity, isArray: true})
getCostCenterFromVR()
```

## POST /api/cost-centers/get-cost-center-snk

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getCostCenterFromSnk` (linha 60).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('get-cost-center-snk')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:editar')
@ApiOkResponse({type: CostCenterSnkEntity, isArray: true})
getCostCenterFromSnk()
```

## POST /api/cost-centers/get-cost-center-type-vr

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getCostCenterTypeFromVR` (linha 69).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('get-cost-center-type-vr')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:editar')
@ApiOkResponse({type: CostCenterTypeVrEntity, isArray: true})
getCostCenterTypeFromVR()
```

## POST /api/cost-centers/create-cost-center-type

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `createCostCenterType` (linha 78).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('create-cost-center-type')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:incluir')
@ApiCreatedResponse({type: CostCenterTypeEntity})
createCostCenterType(@Body() createCostCenterTypeDto: CreateCostCenterTypeDto)
```

## PATCH /api/cost-centers/update-cost-center-type/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateCostCenterType` (linha 87).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Patch('update-cost-center-type/:id')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:editar')
@ApiCreatedResponse({type: CostCenterTypeEntity})
updateCostCenterType(@Param('id', ParseIntPipe) id: number, @Body() updateCostCenterTypeDto: UpdateCostCenterTypeDto)
```

## DELETE /api/cost-centers/delete-cost-center-type/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `removeCostCenterType` (linha 96).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Delete('delete-cost-center-type/:id')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:excluir')
@ApiOkResponse({type: CostCenterTypeEntity})
removeCostCenterType(@Param('id', ParseIntPipe) id: number)
```

## GET /api/cost-centers/find-all-cost-center-types

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findAllCostCenterTypes` (linha 105).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Get('find-all-cost-center-types')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:consultar')
@ApiOkResponse({type: CostCenterTypeEntity, isArray: true})
findAllCostCenterTypes()
```

## GET /api/cost-centers/find-one-cost-center-type/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findOneCostCenterType` (linha 114).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Get('find-one-cost-center-type/:id')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:consultar')
@ApiOkResponse({type: CostCenterTypeEntity})
findOneCostCenterType(@Param('id', ParseIntPipe) id: number)
```

## GET /api/cost-centers/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findOneCostCenter` (linha 123).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Get(':id')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiOkResponse({type: CostCenterEntity})
findOneCostCenter(@Param('id', ParseIntPipe) id: number)
```
