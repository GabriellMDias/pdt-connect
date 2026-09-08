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
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiTags,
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
  uploadImage(@UploadedFile() file: Express.Multer.File | undefined) {
    return this.upload(file, DisplayMediaType.IMAGE);
  }

  @Post("videos")
  @Permissions("display-media:gerenciar")
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  @ApiBody(FILE_UPLOAD_BODY)
  uploadVideo(@UploadedFile() file: Express.Multer.File | undefined) {
    return this.upload(file, DisplayMediaType.VIDEO);
  }

  @Get()
  @Permissions("display-media:consultar")
  listMedia(@Query() query: ListDisplayMediaQueryDto) {
    return this.service.listMedia(query);
  }

  @Get(":id/content")
  @Permissions("display-media:consultar")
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
  createPlaylist(@Body() dto: CreateDisplayMediaPlaylistDto) {
    return this.service.createPlaylist(dto);
  }

  @Get("playlists")
  @Permissions("display-media:consultar")
  listPlaylists(@Query() query: ListDisplayMediaPlaylistsQueryDto) {
    return this.service.listPlaylists(query);
  }

  @Get("playlists/:id")
  @Permissions("display-media:consultar")
  getPlaylist(@Param("id", new ParseUUIDPipe()) playlistId: string) {
    return this.service.getPlaylist(playlistId);
  }

  @Patch("playlists/:id")
  @Permissions("display-media:gerenciar")
  updatePlaylist(
    @Param("id", new ParseUUIDPipe()) playlistId: string,
    @Body() dto: UpdateDisplayMediaPlaylistDto,
  ) {
    return this.service.updatePlaylist(playlistId, dto);
  }

  @Delete("playlists/:id")
  @Permissions("display-media:gerenciar")
  deletePlaylist(@Param("id", new ParseUUIDPipe()) playlistId: string) {
    return this.service.deletePlaylist(playlistId);
  }

  @Post("playlists/:id/items")
  @Permissions("display-media:gerenciar")
  addPlaylistItem(
    @Param("id", new ParseUUIDPipe()) playlistId: string,
    @Body() dto: AddDisplayMediaPlaylistItemDto,
  ) {
    return this.service.addPlaylistItem(playlistId, dto);
  }

  @Delete("playlists/:id/items/:itemId")
  @Permissions("display-media:gerenciar")
  removePlaylistItem(
    @Param("id", new ParseUUIDPipe()) playlistId: string,
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
  ) {
    return this.service.removePlaylistItem(playlistId, itemId);
  }

  @Patch("playlists/:id/items/order")
  @Permissions("display-media:gerenciar")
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
