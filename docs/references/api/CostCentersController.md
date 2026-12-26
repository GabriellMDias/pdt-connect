# CostCentersController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/adm/cost-centers/cost-centers.controller.ts)

## POST /api/cost-centers

Cadastrar um centro de custo no banco próprio

Handler: `createCostCenter` (linha 35).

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

Handler: `findAllCostCenters` (linha 48).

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

Handler: `updateCostCenter` (linha 58).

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

Handler: `removeCostCenter` (linha 72).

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

Handler: `getCostCenterFromVR` (linha 84).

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

Handler: `getCostCenterFromSnk` (linha 95).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('get-cost-center-snk')
@ApiOperation({
    summary: 'Importar novos centros do Sankhya como tipos de rateio',
    description: 'Requer cost-center-types:editar. Web e job reconsultam os vínculos após aguardar outra importação. Por código novo, grava tipo, itens e recibo juntos no VRMaster. Se faltar o vínculo no PDT, retoma a cópia conferida pelo recibo. Confirma vínculo e notificação interna na mesma transação local. Retorna apenas os códigos vinculados nesta execução.',
  })
@ApiCreatedResponse({ type: CostCenterSnkEntity, isArray: true })
@ApiBadRequestResponse({ type: CostCenterErrorEntity, description: 'Parâmetros de integração ausentes ou consulta recusada pelo Sankhya.' })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity, description: 'JWT recusado pela API ou login recusado pelo Sankhya.' })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity, description: 'Parâmetro ausente, tipo 21 sem itens vinculados a centro de nível 3 no VRMaster ou tipo local ausente na associação final.' })
@ApiConflictResponse({ type: CostCenterErrorEntity, description: 'Conflito de vínculo ou recibo, divergência entre origem e cópia registrada ou espera de 5 s pela importação ou reserva de ID. Confira os dois bancos antes de repetir.' })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity, description: 'Falha de integração ou persistência. A cópia exige acesso aos recibos no schema pdtconnect do VRMaster.' })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:editar')
getCostCenterFromSnk()
```

## POST /api/cost-centers/get-cost-center-type-vr

Importar tipos de rateio e itens do VRMaster para o PDT

Handler: `getCostCenterTypeFromVR` (linha 114).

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

Handler: `createCostCenterType` (linha 130).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Post('create-cost-center-type')
@ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    schema: { type: 'string', format: 'uuid' },
    description: 'UUID v4 da tentativa de criação com ID automático. Reenvie a mesma chave com o mesmo usuário e conteúdo. Não combine com id_costcentertype_vr.',
  })
@ApiOperation({
    summary: 'Criar tipo de rateio e sincronizar os itens com o ERP',
    description: 'Com ID automático, cria primeiro o cabeçalho no VRMaster. Com chave, insere itens somente em cabeçalho vazio. O reenvio compatível retoma a reserva ou devolve o cadastro confirmado e recupera um aviso pendente sem duplicá-lo. Sem chave, substitui os itens após salvar no PDT e atualiza o cabeçalho na mesma transação do VRMaster quando o ID é informado.',
  })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiConflictResponse({ type: CostCenterErrorEntity, description: 'Centro sem correspondência de nível 3, item não confirmado no ERP, chave incompatível, cadastro alterado ou pendente, conflito de unicidade ou espera de 5 s pelo bloqueio. Se a falha ocorrer na inserção dos itens, o PDT já foi salvo.' })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity, description: 'A criação pode estar confirmada no PDT. Se falhar a confirmação do aviso, reenvie com a mesma chave, autor e dados. Confira os dois bancos antes de abrir outra inclusão.' })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:incluir')
@ApiCreatedResponse({type: CostCenterTypeRecordEntity})
createCostCenterType(@Body() body: CreateCostCenterTypeDto, @Req() request: { user: { id: number } }, @Headers('idempotency-key') key?: string)
```

## PATCH /api/cost-centers/update-cost-center-type/:id

Editar tipo de rateio e sincronizar os campos enviados com o ERP

Handler: `updateCostCenterType` (linha 158).

```ts
@Controller('cost-centers')
@ApiTags('cost-centers')
@Patch('update-cost-center-type/:id')
@ApiOperation({
    summary: 'Editar tipo de rateio e sincronizar os campos enviados com o ERP',
    description: 'expectedVrTypeId confere o vínculo visto pelo cliente. Para trocar o ID, envie id_costcentertype_vr sem descrição, situação ou substituição dos itens. A troca altera apenas o PDT. Na edição sincronizada, o VRMaster confirma cabeçalho e itens juntos após o commit local. Omitir os itens ou enviar null preserva a lista.',
  })
@ApiBadRequestResponse({ type: CostCenterErrorEntity })
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiForbiddenResponse({ type: CostCenterErrorEntity })
@ApiNotFoundResponse({ type: CostCenterErrorEntity })
@ApiConflictResponse({ type: CostCenterErrorEntity, description: 'Vínculo divergente, troca junto com sincronização, conflito de unicidade, espera de 5 s pelo bloqueio ou centro sem correspondência de nível 3. Se um item não for confirmado na inserção, o PDT mantém a edição e a transação do ERP é desfeita.' })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity, description: 'A edição pode estar confirmada somente no PDT. Confira o cadastro e reenvie os campos e itens necessários após corrigir a causa.' })
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('cost-center-types:editar')
@ApiOkResponse({type: CostCenterTypeRecordEntity})
updateCostCenterType(@Param('id', ParseIntPipe) id: number, @Body() updateCostCenterTypeDto: UpdateCostCenterTypeDto)
```

## DELETE /api/cost-centers/delete-cost-center-type/:id

Excluir o tipo de rateio no banco próprio

Handler: `removeCostCenterType` (linha 177).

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

Handler: `findAllCostCenterTypes` (linha 191).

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

Handler: `findOneCostCenterType` (linha 203).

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

Handler: `findOneCostCenter` (linha 216).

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
