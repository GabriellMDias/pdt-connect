import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiGoneResponse,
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
import { DisplayService } from "./display.service";
import { CreateDisplayDto } from "./dto/create-display.dto";
import { LinkDisplayDto } from "./dto/link-display.dto";
import { LookupDisplayPairingDto } from "./dto/lookup-display-pairing.dto";
import { UnlinkDisplayDto } from "./dto/unlink-display.dto";
import { UpdateDisplayConfigurationDto } from "./dto/update-display-configuration.dto";
import {
  displayAdminDeletionSchema,
  displayAdminDetailSchema,
  displayAdminListItemSchema,
  displayAdminListSchema,
  displayAdminPairingLookupSchema,
} from "./entities/display-admin.schema";
import { DisplayConfigurationEntity, DisplayConfigurationStoreEntity } from "./entities/display-configuration.entity";
import { DisplayPairingErrorEntity } from "./entities/display-pairing.entity";

const displayIdParameter = { name: "id", type: String, format: "uuid", description: "ID lógico do cadastro Display." };

@ApiTags("display-admin")
@ApiBearerAuth()
@ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
export class DisplayAdminController {
  constructor(private readonly displayService: DisplayService) {}

  @Get()
  @ApiOperation({ summary: "Listar Displays com resumo de conexão e diagnóstico", description: "Requer displays:consultar." })
  @ApiOkResponse({ schema: displayAdminListSchema })
  @Permissions("displays:consultar")
  listDisplays() {
    return this.displayService.listDisplays();
  }

  @Post()
  @ApiOperation({ summary: "Criar um cadastro lógico de Display", description: "Requer displays:editar." })
  @ApiCreatedResponse({ schema: displayAdminDetailSchema })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @Permissions("displays:editar")
  createDisplay(@Body() dto: CreateDisplayDto) {
    return this.displayService.createDisplay(dto);
  }

  @Get(":id")
  @ApiOperation({ summary: "Consultar a configuração e o diagnóstico de um Display", description: "Requer displays:consultar." })
  @ApiParam(displayIdParameter)
  @ApiOkResponse({ schema: displayAdminDetailSchema })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  @Permissions("displays:consultar")
  getDisplay(@Param("id", new ParseUUIDPipe()) displayId: string) {
    return this.displayService.getDisplay(displayId);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Editar a configuração do Display usando sua revisão atual", description: "Requer displays:editar." })
  @ApiParam(displayIdParameter)
  @ApiOkResponse({ schema: displayAdminDetailSchema })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  @ApiConflictResponse({ type: DisplayPairingErrorEntity, description: "A revisão da configuração mudou." })
  @Permissions("displays:editar")
  updateDisplay(
    @Param("id", new ParseUUIDPipe()) displayId: string,
    @Body() dto: UpdateDisplayConfigurationDto,
  ) {
    return this.displayService.updateConfiguration(displayId, dto);
  }

  @Post(":id/unlink")
  @ApiOperation({ summary: "Desvincular a TV e revogar sua credencial", description: "Requer displays:editar." })
  @ApiParam(displayIdParameter)
  @ApiOkResponse({ schema: displayAdminDetailSchema })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  @ApiConflictResponse({ type: DisplayPairingErrorEntity, description: "Vínculo ausente ou versão da credencial obsoleta." })
  @HttpCode(200)
  @Permissions("displays:editar")
  unlinkDisplay(
    @Req() req: any,
    @Param("id", new ParseUUIDPipe()) displayId: string,
    @Body() dto: UnlinkDisplayDto,
  ) {
    return this.displayService.unlinkDisplay(
      displayId,
      Number(req.user?.id ?? req.user?.userId),
      dto,
    );
  }

  @Post(":id/link")
  @ApiOperation({ summary: "Vincular uma TV pendente pelo código de pareamento", description: "Requer displays:vincular." })
  @ApiParam(displayIdParameter)
  @ApiOkResponse({ schema: displayAdminListItemSchema })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  @ApiConflictResponse({ type: DisplayPairingErrorEntity })
  @ApiGoneResponse({ type: DisplayPairingErrorEntity, description: "Código de pareamento expirado." })
  @HttpCode(200)
  @Permissions("displays:vincular")
  linkDisplay(
    @Req() req: any,
    @Param("id", new ParseUUIDPipe()) displayId: string,
    @Body() dto: LinkDisplayDto,
  ) {
    return this.displayService.linkDisplay(
      displayId,
      Number(req.user?.id ?? req.user?.userId),
      dto,
    );
  }

  @Delete(":id")
  @ApiOperation({ summary: "Excluir Display e remover seus vínculos e telemetria", description: "Requer displays:editar. Retorna as contagens removidas." })
  @ApiParam(displayIdParameter)
  @ApiOkResponse({ schema: displayAdminDeletionSchema })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  @ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
  @HttpCode(200)
  @Permissions("displays:editar")
  deleteDisplay(@Param("id", new ParseUUIDPipe()) displayId: string) {
    return this.displayService.deleteDisplay(displayId);
  }

  @Post("pairing/lookup")
  @ApiOperation({ summary: "Localizar a TV pendente por código de pareamento", description: "Requer displays:vincular." })
  @ApiOkResponse({ schema: displayAdminPairingLookupSchema })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  @ApiConflictResponse({ type: DisplayPairingErrorEntity })
  @ApiGoneResponse({ type: DisplayPairingErrorEntity, description: "Código de pareamento expirado." })
  @HttpCode(200)
  @Permissions("displays:vincular")
  lookupPairing(@Body() dto: LookupDisplayPairingDto) {
    return this.displayService.lookupPairing(dto);
  }
}
