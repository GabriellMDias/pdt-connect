# DisplayContentController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/display/display-content.controller.ts)

## GET /api/displays/content/manifest

Consultar programação e produtos autorizados para a TV

Handler: `manifest` (linha 57).

```ts
@ApiTags("display-content")
@ApiBearerAuth()
@UseGuards(DisplayAuthGuard)
@Controller("displays/content")
@Get("manifest")
@Header("Cache-Control", "private, no-store")
@ApiOperation({
    summary: "Consultar programação e produtos autorizados para a TV",
  })
@ApiExtraModels(DisplayContentManifestEntity, DisplayCurrentContentEntity)
@ApiQuery({
    name: "revision",
    required: false,
    type: String,
    description:
      "Revisão local de programação; valor inválido solicita o manifesto completo.",
  })
@ApiQuery({
    name: "productsRevision",
    required: false,
    type: String,
    description:
      "Revisão local dos produtos. Omissão preserva o atalho de clientes legados.",
  })
@ApiOkResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(DisplayCurrentContentEntity) },
        { $ref: getSchemaPath(DisplayContentManifestEntity) },
      ],
    },
    headers: {
      "Cache-Control": {
        schema: { type: "string", enum: ["private, no-store"] },
      },
    },
  })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
manifest(@Req() req: { display: DisplayPrincipal }, @Query("revision") revision?: string, @Query("productsRevision") productsRevision?: string)
```

## GET /api/displays/content/media/:mediaId

Baixar mídia associada à programação da TV

Handler: `media` (linha 100).

```ts
@ApiTags("display-content")
@ApiBearerAuth()
@UseGuards(DisplayAuthGuard)
@Controller("displays/content")
@Get("media/:mediaId")
@ApiOperation({ summary: "Baixar mídia associada à programação da TV" })
@ApiParam({ name: "mediaId", format: "uuid" })
@ApiHeader({
    name: "Range",
    required: false,
    description: "Intervalo de bytes processado pelo sendFile existente.",
  })
@ApiOkResponse({
    content: mediaContent,
    headers: {
      "X-Content-SHA256": {
        schema: { type: "string", pattern: "^[a-f0-9]{64}$" },
      },
      "Content-Disposition": { schema: { type: "string" } },
      "Cache-Control": { schema: { type: "string" } },
    },
  })
@ApiResponse({
    status: 206,
    description: "Intervalo de bytes da mídia autorizada.",
    content: mediaContent,
  })
@ApiResponse({
    status: 416,
    description: "Intervalo solicitado fora do arquivo.",
  })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
media(@Req() req: { display: DisplayPrincipal }, @Param("mediaId", new ParseUUIDPipe()) mediaId: string, @Res() response: Response)
```

## GET /api/displays/content/product-images/:listingId/:productId/:imageHash

Baixar uma versão de imagem de produto autorizada para a TV

Handler: `productImage` (linha 152).

```ts
@ApiTags("display-content")
@ApiBearerAuth()
@UseGuards(DisplayAuthGuard)
@Controller("displays/content")
@Get("product-images/:listingId/:productId/:imageHash")
@ApiOperation({
    summary: "Baixar uma versão de imagem de produto autorizada para a TV",
  })
@ApiParam({ name: "listingId", format: "uuid" })
@ApiParam({ name: "productId", schema: { type: "integer" } })
@ApiParam({ name: "imageHash", type: String })
@ApiHeader({
    name: "If-None-Match",
    required: false,
    description: "ETag exato da versão em cache.",
  })
@ApiOkResponse({
    content: imageContent,
    headers: {
      ETag: { schema: { type: "string" } },
      "Content-Length": { schema: { type: "integer" } },
      "Cache-Control": { schema: { type: "string" } },
    },
  })
@ApiResponse({
    status: 304,
    description: "ETag corresponde à versão autorizada; resposta sem corpo.",
  })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiResponse({ status: 502, type: DisplayPairingErrorEntity })
@ApiResponse({ status: 503, type: DisplayPairingErrorEntity })
@ApiResponse({ status: 504, type: DisplayPairingErrorEntity })
productImage(@Req()
    request: {
      display: DisplayPrincipal;
      headers: Record<string, string | string[] | undefined>;
    }, @Param("listingId", new ParseUUIDPipe()) listingId: string, @Param("productId", ParseIntPipe) productId: number, @Param("imageHash") imageHash: string, @Res() response: Response)
```
