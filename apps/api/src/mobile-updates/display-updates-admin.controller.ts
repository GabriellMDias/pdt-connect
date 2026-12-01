import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { AppReleaseProduct } from "@prisma/client";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiInternalServerErrorResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Response } from "express";
import { mkdirSync } from "fs";
import { diskStorage } from "multer";
import { extname, resolve } from "path";
import {
  Permissions,
  PermissionsAny,
} from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { CreateMobileReleaseDto } from "./dto/create-mobile-release.dto";
import { UpdateMobileReleaseDto } from "./dto/update-mobile-release.dto";
import { releaseUploadMaxBytes } from "./mobile-updates.config";
import { MobileUpdatesService } from "./mobile-updates.service";
import { MobileUpdatesStorage } from "./mobile-updates.storage";
import { getStorageLayout } from '../storage/storage-layout';
import {
  DisplayAdminReleaseEntity,
  DisplayReleaseErrorEntity,
  adminDisplayApkContent,
  displayApkAttachmentHeaders,
  displayApkRangeHeaders,
} from "./display-release-contract";

const tempStorage = diskStorage({
  destination: (_req, _file, callback) => {
    const tempUploadDir = resolve(getStorageLayout().uploads, 'display-updates/tmp');
    try {
    mkdirSync(tempUploadDir, { recursive: true });
    callback(null, tempUploadDir);
    } catch (error) { callback(error as Error, tempUploadDir); }
  },
  filename: (_req, file, callback) => {
    const extension = extname(file.originalname || "").toLowerCase() || ".apk";
    callback(
      null,
      `${Date.now()}-${Math.round(Math.random() * 1_000_000_000)}${extension}`,
    );
  },
});

@ApiTags("display-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayReleaseErrorEntity })
@ApiForbiddenResponse({ type: DisplayReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("display-updates/android")
export class DisplayUpdatesAdminController {
  constructor(
    private readonly service: MobileUpdatesService,
    private readonly storage: MobileUpdatesStorage,
  ) {}

  @Get("releases")
  @ApiOperation({
    summary: "Listar releases do PDT Display, inclusive rascunhos",
    description: "Requer uma das permissões display-releases:consultar, display-releases:publicar ou display-releases:baixar.",
  })
  @PermissionsAny(
    "display-releases:consultar",
    "display-releases:publicar",
    "display-releases:baixar",
  )
  @ApiOkResponse({ type: DisplayAdminReleaseEntity, isArray: true })
  list(@Req() req: any) {
    return this.service.listDisplayAndroidReleases(req);
  }

  @Post("releases")
  @ApiOperation({
    summary: "Enviar APK para o canal do PDT Display",
    description: "Requer display-releases:publicar. O build deve superar todos os cadastrados no canal, inclusive rascunhos.",
  })
  @ApiCreatedResponse({ type: DisplayAdminReleaseEntity })
  @ApiBadRequestResponse({ type: DisplayReleaseErrorEntity })
  @ApiConflictResponse({ type: DisplayReleaseErrorEntity })
  @ApiPayloadTooLargeResponse({ type: DisplayReleaseErrorEntity })
  @ApiInternalServerErrorResponse({ type: DisplayReleaseErrorEntity })
  @Permissions("display-releases:publicar")
  @UseInterceptors(
    FileInterceptor("file", {
      storage: tempStorage,
      limits: {
        fileSize: releaseUploadMaxBytes(AppReleaseProduct.PDT_DISPLAY),
      },
    }),
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        file: { type: "string", format: "binary" },
        versionName: { type: "string", example: "1.2.0", maxLength: 32 },
        buildNumber: { type: "integer", example: 12, minimum: 1 },
        changelog: { type: "string" },
        required: { type: "boolean" },
        publishNow: { type: "boolean" },
      },
      required: ["file", "versionName", "buildNumber"],
    },
  })
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: CreateMobileReleaseDto,
    @Req() req: any,
  ) {
    try {
      return await this.service.createDisplayAndroidRelease({
        file,
        dto,
        createdByUserId: Number(req.user?.id ?? 0) || null,
        req,
      });
    } finally {
      await this.storage.deleteTempUpload(file);
    }
  }

  @Patch("releases/:id")
  @ApiOperation({
    summary: "Alterar publicação, destaque e changelog da release do Display",
    description: "Requer display-releases:publicar.",
  })
  @ApiOkResponse({ type: DisplayAdminReleaseEntity })
  @ApiBadRequestResponse({ type: DisplayReleaseErrorEntity })
  @ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
  @ApiConflictResponse({ type: DisplayReleaseErrorEntity })
  @Permissions("display-releases:publicar")
  update(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateMobileReleaseDto,
    @Req() req: any,
  ) {
    return this.service.updateDisplayAndroidRelease(id, dto, req);
  }

  @Delete("releases/:id")
  @ApiOperation({
    summary: "Excluir release do canal do PDT Display",
    description: "Requer display-releases:excluir.",
  })
  @ApiNoContentResponse({ description: "Cadastro removido." })
  @ApiBadRequestResponse({ type: DisplayReleaseErrorEntity })
  @ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
  @HttpCode(204)
  @Permissions("display-releases:excluir")
  async remove(@Param("id", ParseIntPipe) id: number): Promise<void> {
    await this.service.deleteDisplayAndroidRelease(id);
  }

  @Get("releases/:id/download")
  @ApiOperation({
    summary: "Baixar APK do Display pela administração, inclusive rascunho",
    description: "Requer uma das permissões display-releases:consultar, display-releases:publicar ou display-releases:baixar.",
  })
  @ApiHeader({ name: "Range", required: false })
  @ApiHeader({ name: "If-None-Match", required: false })
  @ApiOkResponse({ content: adminDisplayApkContent, headers: displayApkAttachmentHeaders })
  @ApiResponse({ status: 206, description: "Intervalo de bytes da APK.", content: adminDisplayApkContent, headers: displayApkRangeHeaders })
  @ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
  @ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
  @ApiBadRequestResponse({ type: DisplayReleaseErrorEntity })
  @ApiNotFoundResponse({ type: DisplayReleaseErrorEntity })
  @PermissionsAny(
    "display-releases:consultar",
    "display-releases:publicar",
    "display-releases:baixar",
  )
  async download(@Param("id", ParseIntPipe) id: number, @Res() res: Response) {
    const release = await this.service.getDisplayAndroidReleaseDownload(id);
    await new Promise<void>((resolve, reject) => {
      res.download(
        this.storage.resolveAbsolutePath(release.storagePath),
        release.downloadFilename,
        (error) => (error ? reject(error) : resolve()),
      );
    });
  }
}
