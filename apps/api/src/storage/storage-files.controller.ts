import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";
import { pipeline } from "node:stream/promises";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "../auth/guards/permissions.guard";
import { Permissions } from "../auth/decorators/permissions.decorator";
import { StorageFilesService } from "./storage-files.service";
import {
  ManagedFileKeyDto,
  RenameManagedFileDto,
  StorageContentDto,
  StorageListDto,
} from "./storage-files.dto";

@ApiTags("storage-files")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("storage/files")
export class StorageFilesController {
  constructor(private readonly service: StorageFilesService) {}
  @Get("config")
  @Permissions("storage:consultar")
  capabilities() {
    return this.service.capabilities();
  }

  @Get()
  @Permissions("storage:consultar")
  @ApiOperation({
    summary:
      "Listar arquivos e pastas dos domínios autorizados de armazenamento",
  })
  list(@Query() query: StorageListDto) {
    return this.service.list(
      query.area,
      query.path,
      query.q,
      query.page,
      query.pageSize,
    );
  }

  @Get("content")
  @Permissions("storage:baixar")
  @ApiOperation({
    summary:
      "Baixar arquivo privado como anexo, sem expor caminhos ou credenciais na URL",
  })
  async content(@Query() query: StorageContentDto, @Res() response: Response) {
    const file = await this.service.download(query.area, query.key);
    try {
      response.set({
        "Content-Type": "application/octet-stream",
        "Content-Length": String(file.size),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (char) => "%" + char.charCodeAt(0).toString(16))}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      });
      await pipeline(
        file.handle.createReadStream({ autoClose: true }),
        response,
      );
    } finally {
      await file.handle.close().catch(() => undefined);
    }
  }

  @Post("general")
  @Permissions("storage:enviar")
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: { file: { type: "string", format: "binary" } },
    },
  })
  upload(@UploadedFile() file: Express.Multer.File) {
    return this.service.upload(file);
  }

  @Patch("general")
  @Permissions("storage:editar")
  rename(@Body() dto: RenameManagedFileDto) {
    return this.service.rename(dto.key, dto.name);
  }

  @Delete("general")
  @Permissions("storage:excluir")
  delete(@Query() dto: ManagedFileKeyDto) {
    return this.service.delete(dto.key);
  }
}
