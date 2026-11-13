# DisplayProductListingController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display-product-listing/display-product-listing.controller.ts)

## GET /api/display-product-listings/products/search

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `searchProducts` (linha 54).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Get("products/search")
@PermissionsAny("display-product-listings:consultar", "displays:consultar")
searchProducts(@Query() query: SearchDisplayProductsQueryDto)
```

## GET /api/display-product-listings/merchandising

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listMerchandising` (linha 60).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Get("merchandising")
@PermissionsAny("display-product-listings:consultar", "displays:consultar")
listMerchandising(@Query() query: ListMerchandisingQueryDto)
```

## GET /api/display-product-listings

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `list` (linha 66).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Get()
@PermissionsAny("display-product-listings:consultar", "displays:consultar")
list(@Query() query: ListProductListingsQueryDto)
```

## POST /api/display-product-listings

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 72).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Post()
@PermissionsAny("display-product-listings:gerenciar", "displays:editar")
create(@Body() dto: CreateProductListingDto)
```

## GET /api/display-product-listings/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `get` (linha 78).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Get(":id")
@PermissionsAny("display-product-listings:consultar", "displays:consultar")
get(@Param("id", new ParseUUIDPipe()) listingId: string, @Query() query: GetProductListingQueryDto)
```

## GET /api/display-product-listings/:id/products/:productId/image

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `getProductImage` (linha 87).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Get(":id/products/:productId/image")
@PermissionsAny("display-product-listings:consultar", "displays:consultar")
getProductImage(@Param("id", new ParseUUIDPipe()) listingId: string, @Param("productId", ParseIntPipe) productId: number, @Req() request: Request, @Res() response: Response)
```

## PATCH /api/display-product-listings/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `update` (linha 122).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Patch(":id")
@PermissionsAny("display-product-listings:gerenciar", "displays:editar")
update(@Param("id", new ParseUUIDPipe()) listingId: string, @Body() dto: UpdateProductListingDto)
```

## DELETE /api/display-product-listings/:id

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 131).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Delete(":id")
@PermissionsAny("display-product-listings:gerenciar", "displays:editar")
remove(@Param("id", new ParseUUIDPipe()) listingId: string)
```

## POST /api/display-product-listings/:id/products

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `addProducts` (linha 137).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Post(":id/products")
@PermissionsAny("display-product-listings:gerenciar", "displays:editar")
addProducts(@Param("id", new ParseUUIDPipe()) listingId: string, @Body() dto: ProductListingItemsBatchDto)
```

## DELETE /api/display-product-listings/:id/products

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `removeProducts` (linha 146).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Delete(":id/products")
@PermissionsAny("display-product-listings:gerenciar", "displays:editar")
removeProducts(@Param("id", new ParseUUIDPipe()) listingId: string, @Body() dto: ProductListingItemsBatchDto)
```

## POST /api/display-product-listings/:id/products/select-filtered

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `selectFiltered` (linha 155).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Post(":id/products/select-filtered")
@PermissionsAny("display-product-listings:gerenciar", "displays:editar")
selectFiltered(@Param("id", new ParseUUIDPipe()) listingId: string, @Body() filters: ProductFilterDto)
```

## PATCH /api/display-product-listings/:id/products/:productId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `updateHighlight` (linha 164).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-product-listings")
@Patch(":id/products/:productId")
@PermissionsAny("display-product-listings:gerenciar", "displays:editar")
updateHighlight(@Param("id", new ParseUUIDPipe()) listingId: string, @Param("productId", ParseIntPipe) productId: number, @Body() dto: UpdateProductListingHighlightDto)
```
