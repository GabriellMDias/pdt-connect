import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import {
  Permissions,
  PermissionsAny,
} from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { ListMobileDeviceAuditEventsQueryDto } from "./dto/list-mobile-device-audit-events.query.dto";
import { ListMobileDevicesQueryDto } from "./dto/list-mobile-devices.query.dto";
import {
  AuthorizeMobileDeviceDto,
  MobileDeviceAdminActionDto,
  RevokeMobileDeviceDto,
} from "./dto/mobile-device-admin-action.dto";
import { UpdateMobileDeviceStoresDto } from "./dto/update-mobile-device-stores.dto";
import {
  MobileDeviceDetailEntity,
  MobileDeviceMutationResultEntity,
  PaginatedMobileDeviceAuditEventsEntity,
  PaginatedMobileDevicesEntity,
} from "./entities/mobile-device-admin.entity";
import { MobileDeviceAdminService } from "./mobile-device-admin.service";

@ApiTags("mobile-device-admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
@Controller("mobile")
export class MobileDeviceAdminController {
  constructor(private readonly service: MobileDeviceAdminService) {}

  @Get("devices")
  @Permissions("mobile-devices:consultar")
  @ApiOkResponse({ type: PaginatedMobileDevicesEntity })
  listDevices(@Query() query: ListMobileDevicesQueryDto, @Req() req: any) {
    return this.service.listDevices(this.userId(req), query);
  }

  @Get("devices/:id")
  @Permissions("mobile-devices:consultar")
  @ApiOkResponse({ type: MobileDeviceDetailEntity })
  getDevice(
    @Param("id", new ParseUUIDPipe()) deviceId: string,
    @Req() req: any,
  ) {
    return this.service.getDevice(this.userId(req), deviceId);
  }

  @Patch("devices/:id/stores")
  @Permissions("mobile-devices:administrar")
  @ApiOkResponse({ type: MobileDeviceMutationResultEntity })
  updateStores(
    @Param("id", new ParseUUIDPipe()) deviceId: string,
    @Body() dto: UpdateMobileDeviceStoresDto,
    @Req() req: any,
  ) {
    return this.service.updateStores(this.userId(req), deviceId, dto);
  }

  @Post("devices/:id/revoke")
  @HttpCode(200)
  @PermissionsAny(
    "mobile-devices:administrar",
    "mobile:provisionarDispositivo",
  )
  @ApiOkResponse({ type: MobileDeviceMutationResultEntity })
  revokeDevice(
    @Param("id", new ParseUUIDPipe()) deviceId: string,
    @Body() dto: RevokeMobileDeviceDto,
    @Req() req: any,
  ) {
    return this.service.revokeDevice(this.userId(req), deviceId, dto ?? {});
  }

  @Post("devices/:id/authorize")
  @HttpCode(200)
  @Permissions("mobile-devices:administrar")
  @ApiOkResponse({ type: MobileDeviceMutationResultEntity })
  authorizeDevice(
    @Param("id", new ParseUUIDPipe()) deviceId: string,
    @Body() dto: AuthorizeMobileDeviceDto,
    @Req() req: any,
  ) {
    return this.service.authorizeDevice(this.userId(req), deviceId, dto);
  }

  @Post("devices/:id/sessions/revoke")
  @HttpCode(200)
  @Permissions("mobile-device-sessions:revogar")
  @ApiOkResponse({ type: MobileDeviceMutationResultEntity })
  revokeSessions(
    @Param("id", new ParseUUIDPipe()) deviceId: string,
    @Body() dto: MobileDeviceAdminActionDto,
    @Req() req: any,
  ) {
    return this.service.revokeSessions(this.userId(req), deviceId, dto);
  }

  @Get("device-audit-events")
  @Permissions("mobile-device-audit:consultar")
  @ApiOkResponse({ type: PaginatedMobileDeviceAuditEventsEntity })
  listAuditEvents(
    @Query() query: ListMobileDeviceAuditEventsQueryDto,
    @Req() req: any,
  ) {
    return this.service.listAuditEvents(this.userId(req), query);
  }

  private userId(req: any): number {
    return Number(req.user?.id ?? req.user?.userId);
  }
}
