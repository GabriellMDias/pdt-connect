import { Controller, Get, Req, Res } from "@nestjs/common";
import {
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
import { AndroidReleaseErrorEntity } from "./android-release-contract";
import {
  MobileLatestReleaseEntity,
  mobileApkPartialResponse,
  mobileApkResponse,
} from "./mobile-release-contract";

@ApiTags("mobile-updates-public")
@Controller("mobile-updates/android")
export class MobileUpdatesPublicController {
  constructor(
    private readonly mobileUpdatesService: MobileUpdatesService,
    private readonly mobileUpdatesStorage: MobileUpdatesStorage,
  ) {}

  @Get("latest")
  @ApiOperation({
    summary: "Consultar a release Android publicada que o PDT Mobile recebe",
    description: "A seleção prioriza destaque, data de publicação, build e data de criação, em ordem decrescente. O downloadUrl aponta para latest/download e pode resolver outra publicação se o canal mudar.",
  })
  @ApiOkResponse({ type: MobileLatestReleaseEntity })
  @ApiNotFoundResponse({ type: AndroidReleaseErrorEntity })
  async getLatestAndroidRelease(@Req() req: any) {
    return this.mobileUpdatesService.getLatestAndroidReleaseMetadata(req);
  }

  @Get("latest/download")
  @ApiOperation({
    summary: "Baixar a APK atualmente selecionada para o PDT Mobile",
    description: "Resolve a publicação a cada chamada. Usa o download do Express e aceita intervalo e validação condicional.",
  })
  @ApiHeader({ name: "Range", required: false })
  @ApiHeader({ name: "If-None-Match", required: false })
  @ApiOkResponse(mobileApkResponse)
  @ApiResponse(mobileApkPartialResponse)
  @ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
  @ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
  @ApiNotFoundResponse({ type: AndroidReleaseErrorEntity })
  async downloadLatestAndroidRelease(@Res() res: Response) {
    const latest =
      await this.mobileUpdatesService.getLatestPublishedAndroidReleaseOrThrow();
    const absolutePath = this.mobileUpdatesStorage.resolveAbsolutePath(
      latest.storagePath,
    );

    await new Promise<void>((resolve, reject) => {
      res.download(absolutePath, latest.downloadFilename, (error) =>
        error ? reject(error) : resolve(),
      );
    });
  }
}
