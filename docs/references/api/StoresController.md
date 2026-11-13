# StoresController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/stores/stores.controller.ts)

## POST /api/stores

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 17).

```ts
@Controller('stores')
@ApiTags('stores')
@Post()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:incluir')
@ApiBearerAuth()
@ApiCreatedResponse({type: StoreEntity})
create(@Body() createStoreDto: CreateStoreDto)
```

## GET /api/stores

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findAll` (linha 26).

```ts
@Controller('stores')
@ApiTags('stores')
@Get()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:consultar')
@ApiBearerAuth()
@ApiOkResponse({type: StoreEntity, isArray: true})
findAll()
```

## GET /api/stores/options

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findOptions` (linha 35).

```ts
@Controller('stores')
@ApiTags('stores')
@Get('options')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiQuery({ name: 'permissionCode', required: false, type: String })
@ApiOkResponse({type: StoreEntity, isArray: true})
findOptions(@Req() req: any, @Query('permissionCode') permissionCode?: string)
```

## GET /api/stores/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `findOne` (linha 45).

```ts
@Controller('stores')
@ApiTags('stores')
@Get(':id')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:consultar')
@ApiBearerAuth()
@ApiOkResponse({type: StoreEntity})
findOne(@Param('id', ParseIntPipe) id: number)
```

## PATCH /api/stores/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 58).

```ts
@Controller('stores')
@ApiTags('stores')
@Patch(':id')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:editar')
@ApiBearerAuth()
@ApiCreatedResponse({type: StoreEntity})
update(@Param('id', ParseIntPipe) id: number, @Body() updateStoreDto: UpdateStoreDto)
```

## DELETE /api/stores/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 68).

```ts
@Controller('stores')
@ApiTags('stores')
@Delete(':id')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:excluir')
@ApiBearerAuth()
@ApiOkResponse({type: StoreEntity})
remove(@Param('id', ParseIntPipe) id: number)
```

## POST /api/stores/get-stores-vr

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getStoresFromVR` (linha 77).

```ts
@Controller('stores')
@ApiTags('stores')
@Post('get-stores-vr')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('stores:editar')
@ApiBearerAuth()
@ApiOkResponse({type: StoreVrEntity})
getStoresFromVR()
```
