# StoresController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/stores/stores.controller.ts)

## POST /api/stores

Cadastrar uma loja no PDT

Handler: `create` (linha 21).

```ts
@Controller('stores')
@ApiTags('stores')
@Post()
@ApiOperation({ summary: 'Cadastrar uma loja no PDT', description: 'Requer stores:incluir. ID e CNPJ têm unicidade no banco próprio.' })
@ApiBadRequestResponse({ type: StoreErrorEntity })
@ApiUnauthorizedResponse({ type: StoreErrorEntity })
@ApiForbiddenResponse({ type: StoreErrorEntity })
@ApiConflictResponse({ type: StoreErrorEntity })
@ApiInternalServerErrorResponse({ type: StoreErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:incluir')
@ApiBearerAuth()
@ApiCreatedResponse({type: StoreEntity})
create(@Body() createStoreDto: CreateStoreDto)
```

## GET /api/stores

Listar lojas de ID positivo em ordem crescente

Handler: `findAll` (linha 36).

```ts
@Controller('stores')
@ApiTags('stores')
@Get()
@ApiOperation({ summary: 'Listar lojas de ID positivo em ordem crescente', description: 'Requer stores:consultar. Inclui lojas inativas e campos históricos nulos.' })
@ApiUnauthorizedResponse({ type: StoreErrorEntity })
@ApiForbiddenResponse({ type: StoreErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:consultar')
@ApiBearerAuth()
@ApiOkResponse({type: StoreEntity, isArray: true})
findAll()
```

## GET /api/stores/options

Obter opções de lojas para os seletores

Handler: `findOptions` (linha 48).

```ts
@Controller('stores')
@ApiTags('stores')
@Get('options')
@ApiOperation({
    summary: 'Obter opções de lojas para os seletores',
    description: 'Requer JWT. Com permissionCode, aplica as concessões da permissão informada. Sem código ou para o usuário zero, retorna as lojas de ID positivo.',
  })
@ApiUnauthorizedResponse({ type: StoreErrorEntity })
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiQuery({ name: 'permissionCode', required: false, type: String, description: 'Código único de permissão, com espaços externos removidos.' })
@ApiOkResponse({type: StoreEntity, isArray: true})
findOptions(@Req() req: any, @Query('permissionCode') permissionCode?: string)
```

## GET /api/stores/:id

Consultar uma loja pelo ID

Handler: `findOne` (linha 63).

```ts
@Controller('stores')
@ApiTags('stores')
@Get(':id')
@ApiOperation({ summary: 'Consultar uma loja pelo ID', description: 'Requer stores:consultar. A consulta individual também aceita IDs zero ou negativos já cadastrados.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: StoreErrorEntity })
@ApiUnauthorizedResponse({ type: StoreErrorEntity })
@ApiForbiddenResponse({ type: StoreErrorEntity })
@ApiNotFoundResponse({ type: StoreErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:consultar')
@ApiBearerAuth()
@ApiOkResponse({type: StoreEntity})
findOne(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/stores/:id

Atualizar os campos enviados de uma loja

Handler: `update` (linha 82).

```ts
@Controller('stores')
@ApiTags('stores')
@Patch(':id')
@ApiOperation({ summary: 'Atualizar os campos enviados de uma loja', description: 'Requer stores:editar. A troca do ID atualiza também a chave dos parâmetros vinculados. Um vínculo inconsistente impede a troca com 400. Colisão de chave retorna 409 e desfaz a alteração.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: StoreErrorEntity })
@ApiUnauthorizedResponse({ type: StoreErrorEntity })
@ApiForbiddenResponse({ type: StoreErrorEntity })
@ApiNotFoundResponse({ type: StoreErrorEntity })
@ApiConflictResponse({ type: StoreErrorEntity })
@ApiInternalServerErrorResponse({ type: StoreErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:editar')
@ApiBearerAuth()
@ApiOkResponse({type: StoreEntity})
update(@Param('id', ParseIntPipe) id: number, @Body() updateStoreDto: UpdateStoreDto)
```

## DELETE /api/stores/:id

Excluir a loja e retornar o registro removido

Handler: `remove` (linha 100).

```ts
@Controller('stores')
@ApiTags('stores')
@Delete(':id')
@ApiOperation({ summary: 'Excluir a loja e retornar o registro removido', description: 'Requer stores:excluir. Permissões vinculadas à loja, parâmetros por loja e outras dependências restritivas impedem a exclusão. O escopo das permissões é preservado.' })
@ApiParam({ name: 'id', schema: { type: 'integer' } })
@ApiBadRequestResponse({ type: StoreErrorEntity, description: 'ID inválido ou loja com permissões, parâmetros ou outras dependências restritivas.' })
@ApiUnauthorizedResponse({ type: StoreErrorEntity })
@ApiForbiddenResponse({ type: StoreErrorEntity })
@ApiNotFoundResponse({ type: StoreErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:excluir')
@ApiBearerAuth()
@ApiOkResponse({type: StoreEntity})
remove(@Param('id', ParseIntPipe) id: number)
```

## POST /api/stores/get-stores-vr

Importar lojas do VRMaster para o PDT

Handler: `getStoresFromVR` (linha 115).

```ts
@Controller('stores')
@ApiTags('stores')
@Post('get-stores-vr')
@ApiOperation({
    summary: 'Importar lojas do VRMaster para o PDT',
    description: 'Requer stores:editar. Em lojas existentes, atualiza somente a descrição. Lojas novas começam inativas.',
  })
@ApiUnauthorizedResponse({ type: StoreErrorEntity })
@ApiForbiddenResponse({ type: StoreErrorEntity })
@ApiInternalServerErrorResponse({ type: StoreErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:editar')
@ApiBearerAuth()
@ApiCreatedResponse({ type: StoreVrEntity, isArray: true })
getStoresFromVR()
```
