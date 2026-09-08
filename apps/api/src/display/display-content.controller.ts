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
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { DisplayAuthGuard } from "./display-auth.guard";
import { DisplayPrincipal } from "./display-auth.types";
import { DisplayContentService } from "./display-content.service";

@ApiTags("display-content")
@ApiBearerAuth()
@UseGuards(DisplayAuthGuard)
@Controller("displays/content")
export class DisplayContentController {
  constructor(private readonly service: DisplayContentService) {}

  @Get("manifest")
  @Header("Cache-Control", "private, no-store")
  manifest(
    @Req() req: { display: DisplayPrincipal },
    @Query("revision") revision?: string,
    @Query("productsRevision") productsRevision?: string,
  ) {
    return this.service.getManifest(req.display, revision, productsRevision);
  }

  @Get("media/:mediaId")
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
