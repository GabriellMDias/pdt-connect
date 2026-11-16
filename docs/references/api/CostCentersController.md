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

Importar centros de custo de nível 3 do VRMaster para o PDT

Handler: `getCostCenterFromVR` (linha 83).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('get-cost-center-vr')
@ApiOperation({
    summary: 'Importar centros de custo de nível 3 do VRMaster para o PDT',
    description: 'A rota aceita chamadas sem JWT na API atual e grava no banco próprio.',
  })
@ApiCreatedResponse({ type: CostCenterVrEntity, isArray: true })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
getCostCenterFromVR()
```

## POST /api/cost-centers/get-cost-center-snk

Importar novos centros do Sankhya como tipos de rateio

Handler: `getCostCenterFromSnk` (linha 94).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('get-cost-center-snk')
@ApiOperation({
    summary: 'Importar novos centros do Sankhya como tipos de rateio',
    description: 'Requer cost-center-types:editar. Cria o tipo no VRMaster, importa para o PDT e associa o código Sankhya ao final.',
  })
@ApiCreatedResponse({ type: CostCenterSnkEntity, isArray: true })
@ApiBadRequestResponse({ type: CostCenterErrorEntity, description: 'Parâmetros de integração ausentes ou consulta recusada pelo Sankhya.' })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity, description: 'JWT recusado pela API ou login recusado pelo Sankhya.' })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity, description: 'Parâmetro ausente ou tipo local ausente na associação final.' })
@ApiConflictResponse({ type: CostCenterErrorEntity, description: 'Conflito de unicidade na associação do código Sankhya.' })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:editar')
getCostCenterFromSnk()
```

## POST /api/cost-centers/get-cost-center-type-vr

Importar tipos de rateio e itens do VRMaster para o PDT

Handler: `getCostCenterTypeFromVR` (linha 113).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('get-cost-center-type-vr')
@ApiOperation({
    summary: 'Importar tipos de rateio e itens do VRMaster para o PDT',
    description: 'Requer cost-center-types:editar. Retorna tipos agrupados pelo ID externo, com seus itens.',
  })
@ApiCreatedResponse({ type: CostCenterTypeVrGroupedEntity, isArray: true })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:editar')
getCostCenterTypeFromVR()
```

## POST /api/cost-centers/create-cost-center-type

Criar tipo de rateio e sincronizar os itens com o ERP

Handler: `createCostCenterType` (linha 129).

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

Handler: `updateCostCenterType` (linha 144).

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

Handler: `removeCostCenterType` (linha 160).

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

Handler: `findAllCostCenterTypes` (linha 174).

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

Handler: `findOneCostCenterType` (linha 186).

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

Handler: `findOneCostCenter` (linha 199).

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
