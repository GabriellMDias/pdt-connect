# DisplayProductListingAssignmentController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display-product-listing.controller.ts)

## GET /api/displays/:displayId/product-listings

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `list` (linha 32).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Get()
@Permissions("displays:consultar")
list(@Param("displayId", new ParseUUIDPipe()) displayId: string)
```

## GET /api/displays/:displayId/product-listings/available

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `listAvailable` (linha 38).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Get("available")
@Permissions("displays:consultar", "display-product-listings:consultar")
listAvailable(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Query() query: ListAvailableDisplayProductListingsQueryDto)
```

## POST /api/displays/:displayId/product-listings

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `create` (linha 47).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Post()
@Permissions("displays:editar", "display-product-listings:consultar")
create(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Body() dto: CreateDisplayProductListingAssignmentDto)
```

## PATCH /api/displays/:displayId/product-listings/order

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `reorder` (linha 56).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Patch("order")
@Permissions("displays:editar")
reorder(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Body() dto: ReorderDisplayProductListingAssignmentsDto)
```

## PATCH /api/displays/:displayId/product-listings/:assignmentId/active

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `toggle` (linha 65).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Patch(":assignmentId/active")
@Permissions("displays:editar")
toggle(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string, @Body() dto: ToggleDisplayProductListingAssignmentDto)
```

## DELETE /api/displays/:displayId/product-listings/:assignmentId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `remove` (linha 75).

```ts
@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
@Delete(":assignmentId")
@Permissions("displays:editar")
remove(@Param("displayId", new ParseUUIDPipe()) displayId: string, @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string)
```
