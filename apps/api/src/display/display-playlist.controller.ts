import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { CreateDisplayPlaylistAssignmentDto } from "./dto/create-display-playlist-assignment.dto";
import { ReorderDisplayPlaylistAssignmentsDto } from "./dto/reorder-display-playlist-assignments.dto";
import { ToggleDisplayPlaylistAssignmentDto } from "./dto/toggle-display-playlist-assignment.dto";
import { UpdateDisplayPlaylistAssignmentDto } from "./dto/update-display-playlist-assignment.dto";
import { DisplayPlaylistService } from "./display-playlist.service";

@ApiTags("display-playlists")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
export class DisplayPlaylistController {
  constructor(private readonly service: DisplayPlaylistService) {}

  @Get()
  @Permissions("displays:consultar")
  list(@Param("displayId", new ParseUUIDPipe()) displayId: string) {
    return this.service.list(displayId);
  }

  @Post()
  @Permissions("displays:editar")
  create(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Body() dto: CreateDisplayPlaylistAssignmentDto,
  ) {
    return this.service.create(displayId, dto);
  }

  @Patch("order")
  @Permissions("displays:editar")
  reorder(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Body() dto: ReorderDisplayPlaylistAssignmentsDto,
  ) {
    return this.service.reorder(displayId, dto);
  }

  @Patch(":assignmentId/active")
  @Permissions("displays:editar")
  toggle(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Body() dto: ToggleDisplayPlaylistAssignmentDto,
  ) {
    return this.service.toggle(displayId, assignmentId, dto);
  }

  @Patch(":assignmentId")
  @Permissions("displays:editar")
  update(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Body() dto: UpdateDisplayPlaylistAssignmentDto,
  ) {
    return this.service.update(displayId, assignmentId, dto);
  }

  @Delete(":assignmentId")
  @Permissions("displays:editar")
  remove(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
  ) {
    return this.service.remove(displayId, assignmentId);
  }
}
