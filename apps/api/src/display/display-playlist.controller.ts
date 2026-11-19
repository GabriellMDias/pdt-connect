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
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { CreateDisplayPlaylistAssignmentDto } from "./dto/create-display-playlist-assignment.dto";
import { ReorderDisplayPlaylistAssignmentsDto } from "./dto/reorder-display-playlist-assignments.dto";
import { ToggleDisplayPlaylistAssignmentDto } from "./dto/toggle-display-playlist-assignment.dto";
import { UpdateDisplayPlaylistAssignmentDto } from "./dto/update-display-playlist-assignment.dto";
import { DisplayPlaylistService } from "./display-playlist.service";
import { DisplayPairingErrorEntity } from "./entities/display-pairing.entity";
import { DisplayPlaylistsEntity } from "./entities/display-playlist.entity";

const assignmentIdParameter = { name: "assignmentId", schema: { type: "string", format: "uuid" } };

@ApiTags("display-playlists")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/playlists")
export class DisplayPlaylistController {
  constructor(private readonly service: DisplayPlaylistService) {}

  @Get()
  @Permissions("displays:consultar")
  @ApiOperation({ summary: "Listar playlists associadas ao Display lógico", description: "Requer displays:consultar. Inclui vínculos inativos por posição, o fuso e as revisões do Display." })
  @ApiOkResponse({ type: DisplayPlaylistsEntity })
  list(@Param("displayId", new ParseUUIDPipe()) displayId: string) {
    return this.service.list(displayId);
  }

  @Post()
  @Permissions("displays:editar")
  @ApiOperation({ summary: "Associar uma playlist existente ao Display", description: "Requer displays:editar e fuso IANA válido. Acrescenta ao fim, ativa por padrão e incrementa as duas revisões." })
  @ApiCreatedResponse({ type: DisplayPlaylistsEntity })
  @ApiConflictResponse({ type: DisplayPairingErrorEntity })
  create(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Body() dto: CreateDisplayPlaylistAssignmentDto,
  ) {
    return this.service.create(displayId, dto);
  }

  @Patch("order")
  @Permissions("displays:editar")
  @ApiOperation({ summary: "Reordenar todas as associações de um Display", description: "Requer displays:editar. Envie todos os UUIDs de associação atuais exatamente uma vez, inclusive os inativos." })
  @ApiOkResponse({ type: DisplayPlaylistsEntity })
  reorder(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Body() dto: ReorderDisplayPlaylistAssignmentsDto,
  ) {
    return this.service.reorder(displayId, dto);
  }

  @Patch(":assignmentId/active")
  @Permissions("displays:editar")
  @ApiOperation({ summary: "Ativar ou desativar uma associação de playlist", description: "Requer displays:editar. Altera o indicador active e as revisões do Display." })
  @ApiParam(assignmentIdParameter)
  @ApiOkResponse({ type: DisplayPlaylistsEntity })
  toggle(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Body() dto: ToggleDisplayPlaylistAssignmentDto,
  ) {
    return this.service.toggle(displayId, assignmentId, dto);
  }

  @Patch(":assignmentId")
  @Permissions("displays:editar")
  @ApiOperation({ summary: "Substituir a regra de agendamento da associação", description: "Requer displays:editar e fuso IANA válido. Envie a regra completa do tipo selecionado." })
  @ApiParam(assignmentIdParameter)
  @ApiOkResponse({ type: DisplayPlaylistsEntity })
  update(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Body() dto: UpdateDisplayPlaylistAssignmentDto,
  ) {
    return this.service.update(displayId, assignmentId, dto);
  }

  @Delete(":assignmentId")
  @Permissions("displays:editar")
  @ApiOperation({ summary: "Desvincular a playlist e compactar a ordem", description: "Requer displays:editar. Remove a associação deste Display e preserva a playlist e suas mídias." })
  @ApiParam(assignmentIdParameter)
  @ApiOkResponse({ type: DisplayPlaylistsEntity })
  remove(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
  ) {
    return this.service.remove(displayId, assignmentId);
  }
}
