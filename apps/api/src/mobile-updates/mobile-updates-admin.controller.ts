import {
  Body,
  Controller,
  Get,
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
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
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
import { FileInterceptor } from "@nestjs/platform-express";
import { CreateMobileReleaseDto } from "./dto/create-mobile-release.dto";
import { UpdateMobileReleaseDto } from "./dto/update-mobile-release.dto";
import { MobileUpdatesService } from "./mobile-updates.service";
import { MobileUpdatesStorage } from "./mobile-updates.storage";
import { releaseUploadMaxBytes } from "./mobile-updates.config";
import { AppReleaseProduct } from "@prisma/client";
import { getStorageLayout } from '../storage/storage-layout';
import { AndroidReleaseErrorEntity } from "./android-release-contract";
import {
  MobileAdminReleaseEntity,
  mobileApkPartialResponse,
  mobileApkResponse,
} from "./mobile-release-contract";

function tempApkStorage() {
  return diskStorage({
    destination: (_req, _file, callback) => {
      const tempUploadDir = resolve(getStorageLayout().uploads, 'mobile-updates/tmp');
      try {
      mkdirSync(tempUploadDir, { recursive: true });
      callback(null, tempUploadDir);
      } catch (error) { callback(error as Error, tempUploadDir); }
    },
    filename: (_req, file, callback) => {
      const extension =
        extname(file.originalname || "").toLowerCase() || ".apk";
      callback(
        null,
        `${Date.now()}-${Math.round(Math.random() * 1_000_000_000)}${extension}`,
      );
    },
  });
}

@ApiTags("mobile-updates-admin")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: AndroidReleaseErrorEntity })
@ApiForbiddenResponse({ type: AndroidReleaseErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("mobile-updates/android")
export class MobileUpdatesAdminController {
  constructor(
    private readonly mobileUpdatesService: MobileUpdatesService,
    private readonly mobileUpdatesStorage: MobileUpdatesStorage,
  ) {}

  @Get("releases")
  @PermissionsAny(
    "mobile-releases:consultar",
    "mobile-releases:publicar",
    "mobile-releases:baixar",
  )
  @ApiOperation({
    summary: "Listar releases Android do PDT Mobile, inclusive rascunhos",
    description: "Ordena por build decrescente. Requer mobile-releases:consultar, mobile-releases:publicar ou mobile-releases:baixar.",
  })
  @ApiOkResponse({ type: MobileAdminReleaseEntity, isArray: true })
  async listAndroidReleases(@Req() req: any) {
    return this.mobileUpdatesService.listAndroidReleases(req);
  }

  @Post("releases")
  @ApiOperation({
    summary: "Enviar APK para o canal Android do PDT Mobile",
    description: "Requer mobile-releases:publicar. O build deve ser único no canal. publishNow publica e destaca a release. O preflight Android é responsável pela validação da assinatura e do versionCode do arquivo.",
  })
  @ApiCreatedResponse({ type: MobileAdminReleaseEntity })
  @ApiBadRequestResponse({ type: AndroidReleaseErrorEntity })
  @ApiConflictResponse({ type: AndroidReleaseErrorEntity })
  @ApiPayloadTooLargeResponse({ type: AndroidReleaseErrorEntity })
  @ApiInternalServerErrorResponse({ type: AndroidReleaseErrorEntity })
  @Permissions("mobile-releases:publicar")
  @UseInterceptors(
    FileInterceptor("file", {
      storage: tempApkStorage(),
      limits: {
        fileSize: releaseUploadMaxBytes(AppReleaseProduct.PDT_MOBILE),
      },
    }),
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        file: { type: "string", format: "binary" },
        versionName: { type: "string", example: "1.2.1", maxLength: 32 },
        buildNumber: { type: "integer", example: 10201, minimum: 1 },
        changelog: { type: "string" },
        required: { type: "boolean" },
        publishNow: { type: "boolean" },
      },
      required: ["file", "versionName", "buildNumber"],
    },
  })
  async uploadAndroidRelease(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: CreateMobileReleaseDto,
    @Req() req: any,
  ) {
    try {
      return await this.mobileUpdatesService.createAndroidRelease({
        file,
        dto,
        createdByUserId: Number(req.user?.id ?? 0) || null,
        req,
      });
    } finally {
      await this.mobileUpdatesStorage.deleteTempUpload(file);
    }
  }

  @Patch("releases/:id")
  @Permissions("mobile-releases:publicar")
  @ApiOperation({
    summary: "Alterar publicação, destaque, exigência ou changelog do PDT Mobile",
    description: "Requer mobile-releases:publicar. Despublicar remove o destaque e limpa publishedAt. Remover o destaque não promove outra linha automaticamente.",
  })
  @ApiParam({ name: "id", schema: { type: "integer" } })
  @ApiOkResponse({ type: MobileAdminReleaseEntity })
  @ApiBadRequestResponse({ type: AndroidReleaseErrorEntity })
  @ApiNotFoundResponse({ type: AndroidReleaseErrorEntity })
  async updateAndroidRelease(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateMobileReleaseDto,
    @Req() req: any,
  ) {
    return this.mobileUpdatesService.updateAndroidRelease(id, dto, req);
  }

  @Get("releases/:id/download")
  @ApiOperation({
    summary: "Baixar APK do PDT Mobile pela administração, inclusive rascunho",
    description: "Requer mobile-releases:consultar, mobile-releases:publicar ou mobile-releases:baixar.",
  })
  @ApiParam({ name: "id", schema: { type: "integer" } })
  @ApiHeader({ name: "Range", required: false })
  @ApiHeader({ name: "If-None-Match", required: false })
  @ApiOkResponse(mobileApkResponse)
  @ApiResponse(mobileApkPartialResponse)
  @ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
  @ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
  @ApiBadRequestResponse({ type: AndroidReleaseErrorEntity })
  @ApiNotFoundResponse({ type: AndroidReleaseErrorEntity })
  @PermissionsAny(
    "mobile-releases:consultar",
    "mobile-releases:publicar",
    "mobile-releases:baixar",
  )
  async downloadAndroidRelease(
    @Param("id", ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    const release =
      await this.mobileUpdatesService.getAndroidReleaseDownload(id);
    const absolutePath = this.mobileUpdatesStorage.resolveAbsolutePath(
      release.storagePath,
    );

    await new Promise<void>((resolve, reject) => {
      res.download(absolutePath, release.downloadFilename, (error) =>
        error ? reject(error) : resolve(),
      );
    });
  }
}
