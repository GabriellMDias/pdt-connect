# DisplayProductListingAssignmentController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display-product-listing.controller.ts)

## GET /api/displays/:displayId/product-listings

Listar vínculos de listas de produtos do Display

Handler: `list` (linha 58).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Get()
@Permissions("displays:consultar")
@ApiOperation({ summary: "Listar vínculos de listas de produtos do Display", description: "Requer displays:consultar. Inclui a situação atual da lista, os vínculos inativos e a contagem de destaques." })
@ApiOkResponse({ type: DisplayProductListingsEntity })
list(@Param("displayId", new ParseUUIDPipe()) displayId: string)
```

## GET /api/displays/:displayId/product-listings/available

Consultar listas de produtos disponíveis para vínculo

Handler: `listAvailable` (linha 66).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Get("available")
@Permissions("displays:consultar", "display-product-listings:consultar")
@ApiOperation({ summary: "Consultar listas de produtos disponíveis para vínculo", description: "Requer displays:consultar e display-product-listings:consultar. Lista somente ativas ainda não vinculadas à tela e admite listas de outras lojas." })
@ApiOkResponse({ type: DisplayAvailableProductListingsEntity })
listAvailable(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Query() query: ListAvailableDisplayProductListingsQueryDto)
```

## POST /api/displays/:displayId/product-listings

Vincular lista de produtos ativa ao Display

Handler: `create` (linha 77).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Post()
@Permissions("displays:editar", "display-product-listings:consultar")
@ApiOperation({ summary: "Vincular lista de produtos ativa ao Display", description: "Requer displays:editar e display-product-listings:consultar. Acrescenta ao fim e ativa o vínculo por padrão." })
@ApiCreatedResponse({ type: DisplayProductListingsEntity })
@ApiConflictResponse({ type: DisplayPairingErrorEntity })
create(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Body() dto: CreateDisplayProductListingAssignmentDto)
```

## PATCH /api/displays/:displayId/product-listings/order

Reordenar os vínculos de listas de produtos do Display

Handler: `reorder` (linha 89).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Patch("order")
@Permissions("displays:editar")
@ApiOperation({ summary: "Reordenar os vínculos de listas de produtos do Display", description: "Requer displays:editar. Envie todos os IDs atuais da tela, inclusive vínculos inativos, exatamente uma vez." })
@ApiOkResponse({ type: DisplayProductListingsEntity })
reorder(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Body() dto: ReorderDisplayProductListingAssignmentsDto)
```

## PATCH /api/displays/:displayId/product-listings/:assignmentId/active

Alterar a atividade de um vínculo de lista de produtos

Handler: `toggle` (linha 100).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Patch(":assignmentId/active")
@Permissions("displays:editar")
@ApiOperation({ summary: "Alterar a atividade de um vínculo de lista de produtos", description: "Requer displays:editar. A atividade do vínculo é independente da situação da lista no catálogo." })
@ApiParam(assignmentIdParameter)
@ApiOkResponse({ type: DisplayProductListingsEntity })
toggle(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string, @Body() dto: ToggleDisplayProductListingAssignmentDto)
```

## DELETE /api/displays/:displayId/product-listings/:assignmentId

Desvincular uma lista de produtos do Display

Handler: `remove` (linha 113).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Delete(":assignmentId")
@Permissions("displays:editar")
@ApiOperation({ summary: "Desvincular uma lista de produtos do Display", description: "Requer displays:editar. Preserva a lista e seus produtos e compacta a ordem dos vínculos restantes." })
@ApiParam(assignmentIdParameter)
@ApiOkResponse({ type: DisplayProductListingsEntity })
remove(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string)
```
