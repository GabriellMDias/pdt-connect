# CostCentersController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/cost-centers/cost-centers.controller.ts)

## POST /api/cost-centers

Cadastrar um centro de custo no banco próprio

Handler: `createCostCenter` (linha 33).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post()
@ApiOperation({ summary: 'Cadastrar um centro de custo no banco próprio' })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiConflictResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiCreatedResponse({type: CostCenterEntity})
createCostCenter(@Body() createCostCenterDto: CreateCostCenterDto)
```

## GET /api/cost-centers

Listar os centros de custo cadastrados no banco próprio

Handler: `findAllCostCenters` (linha 46).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Get()
@ApiOperation({ summary: 'Listar os centros de custo cadastrados no banco próprio' })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiOkResponse({type: CostCenterEntity, isArray: true})
findAllCostCenters()
```

## PATCH /api/cost-centers/:id

Atualizar campos de um centro de custo pelo ID atual

Handler: `updateCostCenter` (linha 56).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Patch(':id')
@ApiOperation({ summary: 'Atualizar campos de um centro de custo pelo ID atual' })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiConflictResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiOkResponse({type: CostCenterEntity})
updateCostCenter(@Param('id', ParseIntPipe) id: number, @Body() updateCostCenterDto: UpdateCostCenterDto)
```

## DELETE /api/cost-centers/:id

Excluir um centro de custo e retornar o registro removido

Handler: `removeCostCenter` (linha 70).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Delete(':id')
@ApiOperation({ summary: 'Excluir um centro de custo e retornar o registro removido' })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiOkResponse({type: CostCenterEntity})
removeCostCenter(@Param('id', ParseIntPipe) id: number)
```

## POST /api/cost-centers/get-cost-center-vr

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getCostCenterFromVR` (linha 82).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('get-cost-center-vr')
@ApiOkResponse({type: CostCenterVrEntity, isArray: true})
getCostCenterFromVR()
```

## POST /api/cost-centers/get-cost-center-snk

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getCostCenterFromSnk` (linha 88).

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

Handler: `getCostCenterTypeFromVR` (linha 97).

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

Handler: `createCostCenterType` (linha 106).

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

Handler: `updateCostCenterType` (linha 115).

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

Handler: `removeCostCenterType` (linha 124).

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

Handler: `findAllCostCenterTypes` (linha 133).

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

Handler: `findOneCostCenterType` (linha 142).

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

Consultar um centro de custo pelo ID

Handler: `findOneCostCenter` (linha 151).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Get(':id')
@ApiOperation({ summary: 'Consultar um centro de custo pelo ID' })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiOkResponse({type: CostCenterEntity})
findOneCostCenter(@Param('id', ParseIntPipe) id: number)
```
