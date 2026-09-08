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
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { CreateDisplayProductListingAssignmentDto } from "./dto/create-display-product-listing-assignment.dto";
import { ListAvailableDisplayProductListingsQueryDto } from "./dto/list-available-display-product-listings.query.dto";
import { ReorderDisplayProductListingAssignmentsDto } from "./dto/reorder-display-product-listing-assignments.dto";
import { ToggleDisplayProductListingAssignmentDto } from "./dto/toggle-display-product-listing-assignment.dto";
import { DisplayProductListingAssignmentService } from "./display-product-listing.service";

@ApiTags("display-product-listings")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("displays/:displayId/product-listings")
export class DisplayProductListingAssignmentController {
  constructor(
    private readonly service: DisplayProductListingAssignmentService,
  ) {}

  @Get()
  @Permissions("displays:consultar")
  list(@Param("displayId", new ParseUUIDPipe()) displayId: string) {
    return this.service.list(displayId);
  }

  @Get("available")
  @Permissions("displays:consultar", "display-product-listings:consultar")
  listAvailable(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Query() query: ListAvailableDisplayProductListingsQueryDto,
  ) {
    return this.service.listAvailable(displayId, query);
  }

  @Post()
  @Permissions("displays:editar", "display-product-listings:consultar")
  create(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Body() dto: CreateDisplayProductListingAssignmentDto,
  ) {
    return this.service.create(displayId, dto);
  }

  @Patch("order")
  @Permissions("displays:editar")
  reorder(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Body() dto: ReorderDisplayProductListingAssignmentsDto,
  ) {
    return this.service.reorder(displayId, dto);
  }

  @Patch(":assignmentId/active")
  @Permissions("displays:editar")
  toggle(
    @Param("displayId", new ParseUUIDPipe()) displayId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Body() dto: ToggleDisplayProductListingAssignmentDto,
  ) {
    return this.service.toggle(displayId, assignmentId, dto);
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
