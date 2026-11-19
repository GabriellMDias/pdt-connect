import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import type { Response } from "express";
import { DisplayMediaType } from "@prisma/client";
import { FileInterceptor } from "@nestjs/platform-express";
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
  type ApiBodyOptions,
} from "@nestjs/swagger";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { DisplayMediaService } from "./display-media.service";
import { DisplayMediaStorage } from "./display-media.storage";
import { AddDisplayMediaPlaylistItemDto } from "./dto/add-display-media-playlist-item.dto";
import { CreateDisplayMediaPlaylistDto } from "./dto/create-display-media-playlist.dto";
import { ListDisplayMediaPlaylistsQueryDto } from "./dto/list-display-media-playlists.query.dto";
import { ListDisplayMediaQueryDto } from "./dto/list-display-media.query.dto";
import { ReorderDisplayMediaPlaylistItemsDto } from "./dto/reorder-display-media-playlist-items.dto";
import { UpdateDisplayMediaPlaylistDto } from "./dto/update-display-media-playlist.dto";
import { DisplayPairingErrorEntity } from "../display/entities/display-pairing.entity";
import {
  DeletedDisplayMediaPlaylistEntity,
  DisplayMediaEntity,
  DisplayMediaListEntity,
  DisplayMediaPlaylistEntity,
  DisplayMediaPlaylistListEntity,
  displayMediaContentResponse,
  displayMediaPartialContentResponse,
} from "./display-media-contract";

const idParameter = { name: "id", schema: { type: "string", format: "uuid" } };

const FILE_UPLOAD_BODY: ApiBodyOptions = {
  schema: {
    type: "object",
    properties: {
      file: { type: "string", format: "binary" },
    },
    required: ["file"],
  },
};

@ApiTags("display-media")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("display-media")
export class DisplayMediaController {
  constructor(
    private readonly service: DisplayMediaService,
    private readonly storage: DisplayMediaStorage,
  ) {}

  @Post("images")
  @Permissions("display-media:gerenciar")
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  @ApiBody(FILE_UPLOAD_BODY)
  @ApiOperation({ summary: "Enviar imagem ao catálogo do Display", description: "Requer display-media:gerenciar. Aceita JPEG, PNG e WebP. O SHA-256 identifica conteúdo repetido." })
  @ApiCreatedResponse({ type: DisplayMediaEntity })
  @ApiPayloadTooLargeResponse({ type: DisplayPairingErrorEntity })
  uploadImage(@UploadedFile() file: Express.Multer.File | undefined) {
    return this.upload(file, DisplayMediaType.IMAGE);
  }

  @Post("videos")
  @Permissions("display-media:gerenciar")
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  @ApiBody(FILE_UPLOAD_BODY)
  @ApiOperation({ summary: "Enviar vídeo ao catálogo do Display", description: "Requer display-media:gerenciar. Aceita MP4 e WebM. A validação examina MIME, extensão e assinatura inicial." })
  @ApiCreatedResponse({ type: DisplayMediaEntity })
  @ApiPayloadTooLargeResponse({ type: DisplayPairingErrorEntity })
  uploadVideo(@UploadedFile() file: Express.Multer.File | undefined) {
    return this.upload(file, DisplayMediaType.VIDEO);
  }

  @Get()
  @Permissions("display-media:consultar")
  @ApiOperation({ summary: "Listar mídias por tipo e página", description: "Requer display-media:consultar. Ordena pela criação e pelo ID, ambos em ordem decrescente." })
  @ApiOkResponse({ type: DisplayMediaListEntity })
  listMedia(@Query() query: ListDisplayMediaQueryDto) {
    return this.service.listMedia(query);
  }

  @Get(":id/content")
  @Permissions("display-media:consultar")
  @ApiOperation({ summary: "Abrir o arquivo da mídia para prévia", description: "Requer display-media:consultar. A resposta usa cache privado e o MIME registrado. A ausência do registro ou do arquivo retorna 404." })
  @ApiParam(idParameter)
  @ApiHeader({ name: "Range", required: false })
  @ApiHeader({ name: "If-None-Match", required: false })
  @ApiOkResponse(displayMediaContentResponse)
  @ApiResponse(displayMediaPartialContentResponse)
  @ApiResponse({ status: 304, description: "Arquivo inalterado na validação condicional." })
  @ApiResponse({ status: 416, description: "Intervalo fora do arquivo." })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  async getMediaContent(
    @Param("id", new ParseUUIDPipe()) mediaId: string,
    @Res() response: Response,
  ) {
    const media = await this.service.getMediaFile(mediaId);
    await new Promise<void>((resolve, reject) => {
      response.sendFile(
        media.absolutePath,
        {
          headers: {
            "Content-Type": media.mimeType,
            "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(media.originalName)}`,
            "Cache-Control": "private, max-age=3600",
          },
        },
        (error) => (error ? reject(error) : resolve()),
      );
    });
  }

  @Post("playlists")
  @Permissions("display-media:gerenciar")
  @ApiOperation({ summary: "Criar playlist vazia no catálogo", description: "Requer display-media:gerenciar. O tempo padrão de exibição é 10 segundos." })
  @ApiCreatedResponse({ type: DisplayMediaPlaylistEntity })
  createPlaylist(@Body() dto: CreateDisplayMediaPlaylistDto) {
    return this.service.createPlaylist(dto);
  }

  @Get("playlists")
  @Permissions("display-media:consultar")
  @ApiOperation({ summary: "Listar resumos das playlists por página", description: "Requer display-media:consultar. Retorna a contagem de itens por playlist e ordena pela última atualização." })
  @ApiOkResponse({ type: DisplayMediaPlaylistListEntity })
  listPlaylists(@Query() query: ListDisplayMediaPlaylistsQueryDto) {
    return this.service.listPlaylists(query);
  }

  @Get("playlists/:id")
  @Permissions("display-media:consultar")
  @ApiOperation({ summary: "Consultar playlist e os itens na ordem atual", description: "Requer display-media:consultar." })
  @ApiParam(idParameter)
  @ApiOkResponse({ type: DisplayMediaPlaylistEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  getPlaylist(@Param("id", new ParseUUIDPipe()) playlistId: string) {
    return this.service.getPlaylist(playlistId);
  }

  @Patch("playlists/:id")
  @Permissions("display-media:gerenciar")
  @ApiOperation({ summary: "Editar título ou duração padrão da playlist", description: "Requer display-media:gerenciar. A edição incrementa a revisão de conteúdo dos Displays associados." })
  @ApiParam(idParameter)
  @ApiOkResponse({ type: DisplayMediaPlaylistEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  updatePlaylist(
    @Param("id", new ParseUUIDPipe()) playlistId: string,
    @Body() dto: UpdateDisplayMediaPlaylistDto,
  ) {
    return this.service.updatePlaylist(playlistId, dto);
  }

  @Delete("playlists/:id")
  @Permissions("display-media:gerenciar")
  @ApiOperation({ summary: "Excluir playlist sem associações a Displays", description: "Requer display-media:gerenciar. Apaga os itens da playlist e preserva as mídias. Um vínculo ativo ou inativo impede a exclusão." })
  @ApiParam(idParameter)
  @ApiOkResponse({ type: DeletedDisplayMediaPlaylistEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  @ApiConflictResponse({ type: DisplayPairingErrorEntity })
  deletePlaylist(@Param("id", new ParseUUIDPipe()) playlistId: string) {
    return this.service.deletePlaylist(playlistId);
  }

  @Post("playlists/:id/items")
  @Permissions("display-media:gerenciar")
  @ApiOperation({ summary: "Acrescentar uma mídia ao fim da playlist", description: "Requer display-media:gerenciar. Uma mídia pode aparecer em mais de um item." })
  @ApiParam(idParameter)
  @ApiCreatedResponse({ type: DisplayMediaPlaylistEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  addPlaylistItem(
    @Param("id", new ParseUUIDPipe()) playlistId: string,
    @Body() dto: AddDisplayMediaPlaylistItemDto,
  ) {
    return this.service.addPlaylistItem(playlistId, dto);
  }

  @Delete("playlists/:id/items/:itemId")
  @Permissions("display-media:gerenciar")
  @ApiOperation({ summary: "Retirar item da playlist e compactar suas posições", description: "Requer display-media:gerenciar. A mídia continua no catálogo." })
  @ApiParam(idParameter)
  @ApiParam({ name: "itemId", schema: { type: "string", format: "uuid" } })
  @ApiOkResponse({ type: DisplayMediaPlaylistEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  removePlaylistItem(
    @Param("id", new ParseUUIDPipe()) playlistId: string,
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
  ) {
    return this.service.removePlaylistItem(playlistId, itemId);
  }

  @Patch("playlists/:id/items/order")
  @Permissions("display-media:gerenciar")
  @ApiOperation({ summary: "Reordenar todos os itens da playlist", description: "Requer display-media:gerenciar. Envie todos os IDs de itens da playlist exatamente uma vez." })
  @ApiParam(idParameter)
  @ApiOkResponse({ type: DisplayMediaPlaylistEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  reorderPlaylistItems(
    @Param("id", new ParseUUIDPipe()) playlistId: string,
    @Body() dto: ReorderDisplayMediaPlaylistItemsDto,
  ) {
    return this.service.reorderPlaylistItems(playlistId, dto);
  }

  private async upload(
    file: Express.Multer.File | undefined,
    type: DisplayMediaType,
  ) {
    try {
      return await this.service.upload(file, type);
    } finally {
      await this.storage.discardIncomingUpload(file);
    }
  }
}
