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
  ApiExtraModels,
  ApiForbiddenResponse,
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
import { displayAdminDetailSchema, displayAdminListSchema } from "./entities/display-admin.schema";
import { DisplayConfigurationEntity, DisplayConfigurationStoreEntity } from "./entities/display-configuration.entity";
import { DisplayPairingErrorEntity } from "./entities/display-pairing.entity";

@ApiTags("display-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays")
export class DisplayAdminController {
  constructor(private readonly displayService: DisplayService) {}

  @Get()
  @ApiOperation({ summary: "Listar Displays com resumo de conexão e diagnóstico", description: "Requer displays:consultar." })
  @ApiExtraModels(DisplayConfigurationStoreEntity)
  @ApiOkResponse({ schema: displayAdminListSchema })
  @ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
  @ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
  @Permissions("displays:consultar")
  listDisplays() {
    return this.displayService.listDisplays();
  }

  @Post()
  @Permissions("displays:editar")
  createDisplay(@Body() dto: CreateDisplayDto) {
    return this.displayService.createDisplay(dto);
  }

  @Get(":id")
  @ApiOperation({ summary: "Consultar a configuração e o diagnóstico de um Display", description: "Requer displays:consultar." })
  @ApiExtraModels(DisplayConfigurationEntity, DisplayConfigurationStoreEntity)
  @ApiParam({ name: "id", type: String, format: "uuid", description: "ID lógico do cadastro Display." })
  @ApiOkResponse({ schema: displayAdminDetailSchema })
  @ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
  @ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
  @ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
  @ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
  @Permissions("displays:consultar")
  getDisplay(@Param("id", new ParseUUIDPipe()) displayId: string) {
    return this.displayService.getDisplay(displayId);
  }

  @Patch(":id")
  @Permissions("displays:editar")
  updateDisplay(
    @Param("id", new ParseUUIDPipe()) displayId: string,
    @Body() dto: UpdateDisplayConfigurationDto,
  ) {
    return this.displayService.updateConfiguration(displayId, dto);
  }

  @Post(":id/unlink")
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
  @HttpCode(200)
  @Permissions("displays:editar")
  deleteDisplay(@Param("id", new ParseUUIDPipe()) displayId: string) {
    return this.displayService.deleteDisplay(displayId);
  }

  @Post("pairing/lookup")
  @HttpCode(200)
  @Permissions("displays:vincular")
  lookupPairing(@Body() dto: LookupDisplayPairingDto) {
    return this.displayService.lookupPairing(dto);
  }
}
