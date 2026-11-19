# DisplayProductListingController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display-product-listing/display-product-listing.controller.ts)

## GET /api/display-product-listings/products/search

Pesquisar produtos ativos na loja pelo VRMaster

Handler: `searchProducts` (linha 95).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({
    summary: "Pesquisar produtos ativos na loja pelo VRMaster",
    description: "Aplica filtros da loja e marca seleção e destaque quando recebe uma listagem da mesma loja.",
  })
@ApiOkResponse({ type: ProductListingSearchPageEntity })
searchProducts(@Query() query: SearchDisplayProductsQueryDto)
```

## GET /api/display-product-listings/merchandising

Consultar um nível da hierarquia mercadológica

Handler: `listMerchandising` (linha 106).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({
    summary: "Consultar um nível da hierarquia mercadológica",
    description: "Exige o caminho pai completo do nível e retorna opções usadas por produtos ativos na loja.",
  })
@ApiOkResponse({ type: ProductListingMerchandisingEntity })
listMerchandising(@Query() query: ListMerchandisingQueryDto)
```

## GET /api/display-product-listings

Paginar listagens de produtos do Display

Handler: `list` (linha 117).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({ summary: "Paginar listagens de produtos do Display" })
@ApiOkResponse({ type: ProductListingsPageEntity })
list(@Query() query: ListProductListingsQueryDto)
```

## POST /api/display-product-listings

Criar uma listagem vazia para uma loja do PDT

Handler: `create` (linha 125).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({ summary: "Criar uma listagem vazia para uma loja do PDT" })
@ApiCreatedResponse({ type: ProductListingSummaryEntity })
create(@Body() dto: CreateProductListingDto)
```

## GET /api/display-product-listings/:id

Consultar listagem com resumo ou produtos

Handler: `get` (linha 133).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({
    summary: "Consultar listagem com resumo ou produtos",
    description: "includeProducts=false retorna somente o resumo local. O detalhe preserva a seleção de produtos indisponíveis no ERP.",
  })
@ApiParam(listingIdParameter)
@ApiExtraModels(ProductListingSummaryEntity, ProductListingDetailEntity,
    ProductListingResolvedProductEntity, ProductListingSelectionEntity)
@ApiOkResponse({
    schema: {
      oneOf: [
        { allOf: [{ $ref: getSchemaPath(ProductListingSummaryEntity) }, { not: { required: ["products"] } }] },
        { $ref: getSchemaPath(ProductListingDetailEntity) },
      ],
    },
  })
get(@Param("id", new ParseUUIDPipe()) listingId: string, @Query() query: GetProductListingQueryDto)
```

## GET /api/display-product-listings/:id/products/:productId/image

Abrir prévia de imagem de produto na loja da listagem

Handler: `getProductImage` (linha 157).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({
    summary: "Abrir prévia de imagem de produto na loja da listagem",
    description: "A consulta usa o cache da loja ou o provedor. Responde com cache privado e aceita revalidação por ETag.",
  })
@ApiParam(listingIdParameter)
@ApiParam(productIdParameter)
@ApiHeader({ name: "If-None-Match", required: false })
@ApiHeader({ name: "Range", required: false })
@ApiOkResponse(productListingImageResponse)
@ApiResponse({
    ...productListingImageResponse,
    status: 206,
    description: "Intervalo de bytes da imagem.",
    headers: { ...productListingImageResponse.headers, "Content-Range": { schema: { type: "string" } } },
  })
@ApiResponse({ status: 304, description: "Imagem inalterada." })
@ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
@ApiResponse({ status: 502, type: ProductListingCatalogErrorEntity })
@ApiResponse({ status: 503, type: ProductListingCatalogErrorEntity })
@ApiResponse({ status: 504, type: ProductListingCatalogErrorEntity })
getProductImage(@Param("id", new ParseUUIDPipe()) listingId: string, @Param("productId", ParseIntPipe) productId: number, @Req() request: Request, @Res() response: Response)
```

## PATCH /api/display-product-listings/:id

Editar metadados ou trocar a loja da listagem

Handler: `update` (linha 212).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({
    summary: "Editar metadados ou trocar a loja da listagem",
    description: "A troca de loja com produtos selecionados exige confirmação de limpeza. A troca e a limpeza usam a mesma transação.",
  })
@ApiParam(listingIdParameter)
@ApiOkResponse({ type: ProductListingSummaryEntity })
@ApiConflictResponse({ type: ProductListingCatalogErrorEntity })
update(@Param("id", new ParseUUIDPipe()) listingId: string, @Body() dto: UpdateProductListingDto)
```

## DELETE /api/display-product-listings/:id

Excluir listagem sem vínculos com Displays

Handler: `remove` (linha 228).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({ summary: "Excluir listagem sem vínculos com Displays" })
@ApiParam(listingIdParameter)
@ApiOkResponse({ type: ProductListingDeletedEntity })
@ApiConflictResponse({ type: ProductListingCatalogErrorEntity })
remove(@Param("id", new ParseUUIDPipe()) listingId: string)
```

## POST /api/display-product-listings/:id/products

Adicionar produtos ativos da loja à listagem

Handler: `addProducts` (linha 238).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({
    summary: "Adicionar produtos ativos da loja à listagem",
    description: "Produto indisponível rejeita o lote. Repetir o lote contabiliza os itens que já estavam selecionados.",
  })
@ApiParam(listingIdParameter)
@ApiCreatedResponse({ type: ProductListingAddedEntity })
addProducts(@Param("id", new ParseUUIDPipe()) listingId: string, @Body() dto: ProductListingItemsBatchDto)
```

## DELETE /api/display-product-listings/:id/products

Retirar produtos selecionados da listagem

Handler: `removeProducts` (linha 253).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({ summary: "Retirar produtos selecionados da listagem", description: "A remoção usa os IDs da seleção e funciona mesmo quando o produto ficou indisponível no ERP." })
@ApiParam(listingIdParameter)
@ApiOkResponse({ type: ProductListingRemovedEntity })
removeProducts(@Param("id", new ParseUUIDPipe()) listingId: string, @Body() dto: ProductListingItemsBatchDto)
```

## POST /api/display-product-listings/:id/products/select-filtered

Adicionar todos os produtos que correspondem ao filtro da loja

Handler: `selectFiltered` (linha 265).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({ summary: "Adicionar todos os produtos que correspondem ao filtro da loja" })
@ApiParam(listingIdParameter)
@ApiCreatedResponse({ type: ProductListingFilteredEntity })
selectFiltered(@Param("id", new ParseUUIDPipe()) listingId: string, @Body() filters: ProductFilterDto)
```

## PATCH /api/display-product-listings/:id/products/:productId

Alterar destaque de um produto selecionado

Handler: `updateHighlight` (linha 277).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ProductListingCatalogErrorEntity })
@ApiForbiddenResponse({ type: ProductListingCatalogErrorEntity })
@ApiBadRequestResponse({ type: ProductListingCatalogErrorEntity })
@ApiNotFoundResponse({ type: ProductListingCatalogErrorEntity })
@ApiInternalServerErrorResponse({ type: ProductListingCatalogErrorEntity })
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
@ApiOperation({ summary: "Alterar destaque de um produto selecionado", description: "Ativar o destaque exige uma imagem disponível. Desativar altera apenas a seleção." })
@ApiParam(listingIdParameter)
@ApiParam(productIdParameter)
@ApiOkResponse({ type: ProductListingHighlightEntity })
updateHighlight(@Param("id", new ParseUUIDPipe()) listingId: string, @Param("productId", ParseIntPipe) productId: number, @Body() dto: UpdateProductListingHighlightDto)
```
