# DisplayContentController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display-content.controller.ts)

## GET /api/displays/content/manifest

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `manifest` (linha 26).

```ts
@ApiTags("display-content")
@ApiBearerAuth()
@UseGuards(DisplayAuthGuard)
@Controller("displays/content")
@Get("manifest")
@Header("Cache-Control", "private, no-store")
manifest(@Req() req: { display: DisplayPrincipal }, @Query("revision") revision?: string, @Query("productsRevision") productsRevision?: string)
```

## GET /api/displays/content/media/:mediaId

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `media` (linha 36).

```ts
@ApiTags("display-content")
@ApiBearerAuth()
@UseGuards(DisplayAuthGuard)
@Controller("displays/content")
@Get("media/:mediaId")
media(@Req() req: { display: DisplayPrincipal }, @Param("mediaId", new ParseUUIDPipe()) mediaId: string, @Res() response: Response)
```

## GET /api/displays/content/product-images/:listingId/:productId/:imageHash

Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.

Handler: `productImage` (linha 59).

```ts
@ApiTags("display-content")
@ApiBearerAuth()
@UseGuards(DisplayAuthGuard)
@Controller("displays/content")
@Get("product-images/:listingId/:productId/:imageHash")
productImage(@Req()
    request: {
      display: DisplayPrincipal;
      headers: Record<string, string | string[] | undefined>;
    }, @Param("listingId", new ParseUUIDPipe()) listingId: string, @Param("productId", ParseIntPipe) productId: number, @Param("imageHash") imageHash: string, @Res() response: Response)
```
