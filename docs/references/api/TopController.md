# TopController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/fiscal/top/top.controller.ts)

## GET /api/top/tipmov

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getTipMov` (linha 28).

```ts
@Controller('top')
@ApiTags('top')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(TipMovEntity, TipoRestricaoEntity, RestricaoTopEntity, TopEntity)
@Get('tipmov')
@Permissions('top-restrictions:consultar')
@ApiOkResponse({ type: TipMovEntity, isArray: true})
getTipMov()
```

## GET /api/top/tipo-restricao

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getTipoRestricao` (linha 35).

```ts
@Controller('top')
@ApiTags('top')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(TipMovEntity, TipoRestricaoEntity, RestricaoTopEntity, TopEntity)
@Get('tipo-restricao')
@Permissions('top-restrictions:consultar')
@ApiOkResponse({ type: TipoRestricaoEntity, isArray: true})
getTipoRestricao()
```

## GET /api/top/restricao-top

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getRestricaoTop` (linha 42).

```ts
@Controller('top')
@ApiTags('top')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(TipMovEntity, TipoRestricaoEntity, RestricaoTopEntity, TopEntity)
@Get('restricao-top')
@Permissions('top-restrictions:consultar')
@ApiOkResponse({ type: RestricaoTopEntity, isArray: true})
@ApiQuery({ name: 'codtipoper', required: true, type: Number, example: '56' })
@ApiQuery({ name: 'tipmov', required: true, type: Number, example: '1' })
@ApiQuery({name: 'tiporestricao', required: true, type: Number, example: '6'})
getRestricaoTop(@Query(new ValidationPipe({ transform: true })) dto: RestricaoTopQueryDto)
```

## GET /api/top/list

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getTops` (linha 52).

```ts
@Controller('top')
@ApiTags('top')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(TipMovEntity, TipoRestricaoEntity, RestricaoTopEntity, TopEntity)
@Get('list')
@Permissions('top-restrictions:consultar')
@ApiOkResponse({ type: TopEntity, isArray: true })
getTops()
```

## GET /api/top/stores

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getStores` (linha 59).

```ts
@Controller('top')
@ApiTags('top')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(TipMovEntity, TipoRestricaoEntity, RestricaoTopEntity, TopEntity)
@Get("stores")
@Permissions("top-restrictions:consultar")
@ApiQuery({ name: "q", required: false, type: String, example: "1 ou matriz" })
@ApiQuery({ name: "page", required: false, type: Number, example: 1 })
@ApiQuery({ name: "limit", required: false, type: Number, example: 20 })
@ApiOkResponse({
    schema: {
        example: {
        data: [{ id: 1, descricao: "Matriz" }],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
    },
    })
getStores(@Query(new ValidationPipe({ transform: true })) dto: GetStoresQueryDto)
```

## GET /api/top/suppliers

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getSuppliers` (linha 76).

```ts
@Controller('top')
@ApiTags('top')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(TipMovEntity, TipoRestricaoEntity, RestricaoTopEntity, TopEntity)
@Get("suppliers")
@Permissions("top-restrictions:consultar")
@ApiQuery({ name: "q", required: false, type: String, example: "123 ou comercio" })
@ApiQuery({ name: "page", required: false, type: Number, example: 1 })
@ApiQuery({ name: "limit", required: false, type: Number, example: 20 })
@ApiOkResponse({
    schema: {
        example: {
        data: [{ id: 10, razaosocial: "Comércio XYZ LTDA" }],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
    },
    })
getSuppliers(@Query(new ValidationPipe({ transform: true }))
    dto: GetSuppliersQueryDto)
```

## GET /api/top/products

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getProducts` (linha 96).

```ts
@Controller('top')
@ApiTags('top')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(TipMovEntity, TipoRestricaoEntity, RestricaoTopEntity, TopEntity)
@Get("products")
@Permissions("top-restrictions:consultar")
@ApiQuery({ name: "q", required: false, type: String, example: "arroz ou 100" })
@ApiQuery({ name: "page", required: false, type: Number, example: 1 })
@ApiQuery({ name: "limit", required: false, type: Number, example: 20 })
@ApiOkResponse({
    schema: {
        example: {
        data: [
            { id: 10, descricaocompleta: "Arroz Tipo 1 5kg" }
        ],
        meta: {
            page: 1,
            limit: 20,
            total: 1,
            totalPages: 1
        }
        }
    }
    })
getProducts(@Query(new ValidationPipe({ transform: true }))
    dto: GetProductsQueryDto)
```

## GET /api/top/users

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getUsers` (linha 123).

```ts
@Controller('top')
@ApiTags('top')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(TipMovEntity, TipoRestricaoEntity, RestricaoTopEntity, TopEntity)
@Get("users")
@Permissions("top-restrictions:consultar")
@ApiQuery({ name: "q", required: false, type: String, example: "joao ou 15" })
@ApiQuery({ name: "page", required: false, type: Number, example: 1 })
@ApiQuery({ name: "limit", required: false, type: Number, example: 20 })
@ApiOkResponse({
    schema: {
        example: {
        data: [{ id: 5, nome: "João da Silva" }],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
    },
    })
getUsers(@Query(new ValidationPipe({ transform: true }))
    dto: GetUsersQueryDto)
```

## GET /api/top/product-types

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getProductTypes` (linha 143).

```ts
@Controller('top')
@ApiTags('top')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(TipMovEntity, TipoRestricaoEntity, RestricaoTopEntity, TopEntity)
@Get("product-types")
@Permissions("top-restrictions:consultar")
@ApiQuery({ name: "q", required: false, type: String, example: "alimento ou 2" })
@ApiQuery({ name: "page", required: false, type: Number, example: 1 })
@ApiQuery({ name: "limit", required: false, type: Number, example: 20 })
@ApiOkResponse({
    schema: {
        example: {
        data: [{ id: 1, descricao: "Alimentos" }],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
    },
    })
getProductTypes(@Query(new ValidationPipe({ transform: true }))
    dto: GetProductTypesQueryDto)
```

## PUT /api/top/restricao-top

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateRestricaoTop` (linha 163).

```ts
@Controller('top')
@ApiTags('top')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiExtraModels(TipMovEntity, TipoRestricaoEntity, RestricaoTopEntity, TopEntity)
@Put('restricao-top')
@Permissions('top-restrictions:editar')
@ApiOkResponse({ type: RestricaoTopEntity})
updateRestricaoTop(@Body() dto: UpdateRestricaoTopDto)
```
