import { Controller, Get, Param, ParseIntPipe, Req, Res } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";
import { MobileUpdatesService } from "./mobile-updates.service";
import { MobileUpdatesStorage } from "./mobile-updates.storage";
import {
  DisplayLatestReleaseEntity,
  DisplayReleaseErrorEntity,
  displayApkContent,
  displayApkRangeHeaders,
  publicDisplayApkHeaders,
} from "./display-release-contract";

@ApiTags("display-updates-public")
@Controller("display-updates/android")
export class DisplayUpdatesPublicController {
  constructor(
    private readonly service: MobileUpdatesService,
    private readonly storage: MobileUpdatesStorage,
  ) {}

  @Get("latest")
  @ApiOperation({ summary: "Consultar a release publicada com maior build do Display" })
  @ApiOkResponse({ type: DisplayLatestReleaseEntity })
  @ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
  latest(@Req() req: any) {
    return this.service.getLatestDisplayAndroidReleaseMetadata(req);
  }

  @Get("latest/download")
  @ApiOperation({ summary: "Baixar a APK publicada com maior build do Display" })
  @ApiHeader({ name: "If-None-Match", required: false, description: "ETag retornado em um download anterior." })
  @ApiHeader({ name: "Range", required: false, description: "Intervalo de bytes processado por Express." })
  @ApiOkResponse({ content: displayApkContent, headers: publicDisplayApkHeaders("public, max-age=60") })
  @ApiResponse({ status: 206, description: "Intervalo de bytes da APK.", content: displayApkContent, headers: displayApkRangeHeaders })
  @ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
  @ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
  @ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
  async downloadLatest(@Res() res: Response) {
    const release =
      await this.service.getLatestPublishedDisplayAndroidReleaseOrThrow();
    await this.sendRelease(res, release, false);
  }

  @Get("public/releases/:id/download")
  @ApiOperation({ summary: "Baixar uma APK publicada do Display pelo ID" })
  @ApiHeader({ name: "If-None-Match", required: false, description: "ETag retornado em um download anterior." })
  @ApiHeader({ name: "Range", required: false, description: "Intervalo de bytes processado por Express." })
  @ApiOkResponse({ content: displayApkContent, headers: publicDisplayApkHeaders("public, max-age=31536000, immutable") })
  @ApiResponse({ status: 206, description: "Intervalo de bytes da APK.", content: displayApkContent, headers: displayApkRangeHeaders })
  @ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
  @ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
  @ApiBadRequestResponse({ type: DisplayReleaseErrorEntity })
  @ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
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
