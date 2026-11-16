import {
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiExtraModels,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import type { Response } from "express";
import { DisplayAuthGuard } from "./display-auth.guard";
import { DisplayPrincipal } from "./display-auth.types";
import { DisplayContentService } from "./display-content.service";
import {
  DisplayContentManifestEntity,
  DisplayCurrentContentEntity,
} from "./entities/display-content.entity";
import { DisplayPairingErrorEntity } from "./entities/display-pairing.entity";

const imageContent = Object.fromEntries(
  ["image/jpeg", "image/png", "image/webp"].map((mime) => [
    mime,
    { schema: { type: "string", format: "binary" } },
  ]),
);
const mediaContent = {
  ...imageContent,
  "video/mp4": { schema: { type: "string", format: "binary" } },
  "video/webm": { schema: { type: "string", format: "binary" } },
};

@ApiTags("display-content")
@ApiBearerAuth()
@UseGuards(DisplayAuthGuard)
@Controller("displays/content")
export class DisplayContentController {
  constructor(private readonly service: DisplayContentService) {}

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
  manifest(
    @Req() req: { display: DisplayPrincipal },
    @Query("revision") revision?: string,
    @Query("productsRevision") productsRevision?: string,
  ) {
    return this.service.getManifest(req.display, revision, productsRevision);
  }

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
  async media(
    @Req() req: { display: DisplayPrincipal },
    @Param("mediaId", new ParseUUIDPipe()) mediaId: string,
    @Res() response: Response,
  ) {
    const media = await this.service.getMediaFile(req.display, mediaId);
    await new Promise<void>((resolve, reject) => {
      response.sendFile(
        media.absolutePath,
        {
          headers: {
            "Content-Type": media.mimeType,
            "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(media.originalName)}`,
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-SHA256": media.sha256,
          },
        },
        (error) => (error ? reject(error) : resolve()),
      );
    });
  }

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
  async productImage(
    @Req()
    request: {
      display: DisplayPrincipal;
      headers: Record<string, string | string[] | undefined>;
    },
    @Param("listingId", new ParseUUIDPipe()) listingId: string,
    @Param("productId", ParseIntPipe) productId: number,
    @Param("imageHash") imageHash: string,
    @Res() response: Response,
  ) {
    const image = await this.service.getProductImageFile(
      request.display,
      listingId,
      productId,
      imageHash,
    );
    if (request.headers["if-none-match"] === image.etag) {
      response.status(304).end();
      return;
    }
    await new Promise<void>((resolve, reject) => {
      response.sendFile(
        image.absolutePath,
        {
          headers: {
            "Content-Type": image.mimeType,
            "Content-Length": image.sizeBytes.toString(),
            "Cache-Control": `private, max-age=${image.clientCacheSeconds}`,
            ETag: image.etag,
          },
        },
        (error) => (error ? reject(error) : resolve()),
      );
    });
  }
}
