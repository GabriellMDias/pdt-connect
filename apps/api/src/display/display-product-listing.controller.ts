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
import { CreateDisplayProductListingAssignmentDto } from "./dto/create-display-product-listing-assignment.dto";
import { ListAvailableDisplayProductListingsQueryDto } from "./dto/list-available-display-product-listings.query.dto";
import { ReorderDisplayProductListingAssignmentsDto } from "./dto/reorder-display-product-listing-assignments.dto";
import { ToggleDisplayProductListingAssignmentDto } from "./dto/toggle-display-product-listing-assignment.dto";
import { DisplayProductListingAssignmentService } from "./display-product-listing.service";
import { DisplayPairingErrorEntity } from "./entities/display-pairing.entity";
import {
  DisplayAvailableProductListingsEntity,
  DisplayProductListingsEntity,
} from "./entities/display-product-listing-assignment.entity";

const assignmentIdParameter = { name: "assignmentId", schema: { type: "string", format: "uuid" } };

@ApiTags("display-product-listings")
@ApiBearerAuth()
@ApiParam({ name: "displayId", schema: { type: "string", format: "uuid" } })
@ApiUnauthorizedResponse({ type: DisplayPairingErrorEntity })
@ApiForbiddenResponse({ type: DisplayPairingErrorEntity })
@ApiBadRequestResponse({ type: DisplayPairingErrorEntity })
@ApiNotFoundResponse({ type: DisplayPairingErrorEntity })
@ApiInternalServerErrorResponse({ type: DisplayPairingErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
export class DisplayProductListingAssignmentController {
  constructor(
    private readonly service: DisplayProductListingAssignmentService,
  ) {}

  @Get()
  @Permissions("displays:consultar")
  @ApiOperation({ summary: "Listar vínculos de listas de produtos do Display", description: "Requer displays:consultar. Inclui a situação atual da lista, os vínculos inativos e a contagem de destaques." })
  @ApiOkResponse({ type: DisplayProductListingsEntity })
  list(@Param("displayId", new ParseUUIDPipe()) displayId: string) {
    return this.service.list(displayId);
  }

  @Get("available")
  @Permissions("displays:consultar", "display-product-listings:consultar")
  @ApiOperation({ summary: "Consultar listas de produtos disponíveis para vínculo", description: "Requer displays:consultar e display-product-listings:consultar. Lista somente ativas ainda não vinculadas à tela e admite listas de outras lojas." })
  @ApiOkResponse({ type: DisplayAvailableProductListingsEntity })
  listAvailable(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Query() query: ListAvailableDisplayProductListingsQueryDto,
  ) {
    return this.service.listAvailable(displayId, query);
  }

  @Post()
  @Permissions("displays:editar", "display-product-listings:consultar")
  @ApiOperation({ summary: "Vincular lista de produtos ativa ao Display", description: "Requer displays:editar e display-product-listings:consultar. Acrescenta ao fim e ativa o vínculo por padrão." })
  @ApiCreatedResponse({ type: DisplayProductListingsEntity })
  @ApiConflictResponse({ type: DisplayPairingErrorEntity })
  create(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Body() dto: CreateDisplayProductListingAssignmentDto,
  ) {
    return this.service.create(displayId, dto);
  }

  @Patch("order")
  @Permissions("displays:editar")
  @ApiOperation({ summary: "Reordenar os vínculos de listas de produtos do Display", description: "Requer displays:editar. Envie todos os IDs atuais da tela, inclusive vínculos inativos, exatamente uma vez." })
  @ApiOkResponse({ type: DisplayProductListingsEntity })
  reorder(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Body() dto: ReorderDisplayProductListingAssignmentsDto,
  ) {
    return this.service.reorder(displayId, dto);
  }

  @Patch(":assignmentId/active")
  @Permissions("displays:editar")
  @ApiOperation({ summary: "Alterar a atividade de um vínculo de lista de produtos", description: "Requer displays:editar. A atividade do vínculo é independente da situação da lista no catálogo." })
  @ApiParam(assignmentIdParameter)
  @ApiOkResponse({ type: DisplayProductListingsEntity })
  toggle(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Body() dto: ToggleDisplayProductListingAssignmentDto,
  ) {
    return this.service.toggle(displayId, assignmentId, dto);
  }

  @Delete(":assignmentId")
  @Permissions("displays:editar")
  @ApiOperation({ summary: "Desvincular uma lista de produtos do Display", description: "Requer displays:editar. Preserva a lista e seus produtos e compacta a ordem dos vínculos restantes." })
  @ApiParam(assignmentIdParameter)
  @ApiOkResponse({ type: DisplayProductListingsEntity })
  remove(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
  ) {
    return this.service.remove(displayId, assignmentId);
  }
}
