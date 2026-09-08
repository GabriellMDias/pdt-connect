import { Controller, Get, Param, ParseIntPipe, Req, Res } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { MobileUpdatesService } from "./mobile-updates.service";
import { MobileUpdatesStorage } from "./mobile-updates.storage";

@ApiTags("display-updates-public")
@Controller("display-updates/android")
export class DisplayUpdatesPublicController {
  constructor(
    private readonly service: MobileUpdatesService,
    private readonly storage: MobileUpdatesStorage,
  ) {}

  @Get("latest")
  @ApiOkResponse({ type: Object })
  latest(@Req() req: any) {
    return this.service.getLatestDisplayAndroidReleaseMetadata(req);
  }

  @Get("latest/download")
  async downloadLatest(@Res() res: Response) {
    const release =
      await this.service.getLatestPublishedDisplayAndroidReleaseOrThrow();
    await this.sendRelease(res, release, false);
  }

  @Get("public/releases/:id/download")
  async downloadPublished(
    @Param("id", ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    const release = await this.service.getDisplayAndroidReleaseDownload(
      id,
      true,
    );
    await this.sendRelease(res, release, true);
  }

  private async sendRelease(
    res: Response,
    release: {
      storagePath: string;
      downloadFilename: string;
      mimeType: string;
      fileSizeBytes: bigint;
      sha256: string;
    },
    immutable: boolean,
  ): Promise<void> {
    res.setHeader("Content-Type", release.mimeType);
    res.setHeader("Content-Length", release.fileSizeBytes.toString());
    res.setHeader("ETag", `"${release.sha256}"`);
    res.setHeader(
      "Cache-Control",
      immutable ? "public, max-age=31536000, immutable" : "public, max-age=60",
    );
    await new Promise<void>((resolve, reject) => {
      res.download(
        this.storage.resolveAbsolutePath(release.storagePath),
        release.downloadFilename,
        (error) => (error ? reject(error) : resolve()),
      );
    });
  }
}
