# CostCentersController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/cost-centers/cost-centers.controller.ts)

## POST /api/cost-centers

Cadastrar um centro de custo no banco próprio

Handler: `createCostCenter` (linha 34).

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

Handler: `findAllCostCenters` (linha 47).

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

Handler: `updateCostCenter` (linha 57).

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

Handler: `removeCostCenter` (linha 71).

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

Handler: `getCostCenterFromVR` (linha 83).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('get-cost-center-vr')
@ApiOkResponse({type: CostCenterVrEntity, isArray: true})
getCostCenterFromVR()
```

## POST /api/cost-centers/get-cost-center-snk

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getCostCenterFromSnk` (linha 89).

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

Handler: `getCostCenterTypeFromVR` (linha 98).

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

Criar tipo de rateio e sincronizar os itens com o ERP

Handler: `createCostCenterType` (linha 107).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('create-cost-center-type')
@ApiOperation({ summary: 'Criar tipo de rateio e sincronizar os itens com o ERP' })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiConflictResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:incluir')
@ApiCreatedResponse({type: CostCenterTypeRecordEntity})
createCostCenterType(@Body() createCostCenterTypeDto: CreateCostCenterTypeDto)
```

## PATCH /api/cost-centers/update-cost-center-type/:id

Editar tipo de rateio e sincronizar os campos enviados com o ERP

Handler: `updateCostCenterType` (linha 122).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Patch('update-cost-center-type/:id')
@ApiOperation({ summary: 'Editar tipo de rateio e sincronizar os campos enviados com o ERP' })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiConflictResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:editar')
@ApiOkResponse({type: CostCenterTypeRecordEntity})
updateCostCenterType(@Param('id', ParseIntPipe) id: number, @Body() updateCostCenterTypeDto: UpdateCostCenterTypeDto)
```

## DELETE /api/cost-centers/delete-cost-center-type/:id

Excluir o tipo de rateio no banco próprio

Handler: `removeCostCenterType` (linha 138).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Delete('delete-cost-center-type/:id')
@ApiOperation({ summary: 'Excluir o tipo de rateio no banco próprio' })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:excluir')
@ApiOkResponse({type: CostCenterTypeRecordEntity})
removeCostCenterType(@Param('id', ParseIntPipe) id: number)
```

## GET /api/cost-centers/find-all-cost-center-types

Listar os tipos de rateio com os itens do banco próprio

Handler: `findAllCostCenterTypes` (linha 152).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Get('find-all-cost-center-types')
@ApiOperation({ summary: 'Listar os tipos de rateio com os itens do banco próprio' })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:consultar')
@ApiOkResponse({type: CostCenterTypeEntity, isArray: true})
findAllCostCenterTypes()
```

## GET /api/cost-centers/find-one-cost-center-type/:id

Consultar os campos de um tipo de rateio pelo ID

Handler: `findOneCostCenterType` (linha 164).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Get('find-one-cost-center-type/:id')
@ApiOperation({ summary: 'Consultar os campos de um tipo de rateio pelo ID' })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:consultar')
@ApiOkResponse({type: CostCenterTypeRecordEntity, description: 'Objeto com os campos do tipo. Retorno vazio com status 200 quando o ID não existe.'})
findOneCostCenterType(@Param('id', ParseIntPipe) id: number)
```

## GET /api/cost-centers/:id

Consultar um centro de custo pelo ID

Handler: `findOneCostCenter` (linha 177).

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
