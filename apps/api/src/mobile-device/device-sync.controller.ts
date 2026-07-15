import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PullMobileSyncCatalogDto } from "src/mobile-sync/dto/pull-mobile-sync-catalog.dto";
import { PushMobileSyncEventsDto } from "src/mobile-sync/dto/push-mobile-sync-events.dto";
import { MobileSyncCatalogService } from "src/mobile-sync/mobile-sync.catalog.service";
import { MobileSyncService } from "src/mobile-sync/mobile-sync.service";
import { DeviceAuthGuard } from "./device-auth.guard";
import { DeviceSyncPrincipal } from "./device-auth.types";
import { MobileBootstrapQueryDto } from "./dto/mobile-bootstrap.query.dto";
import { MobileDeviceService } from "./mobile-device.service";

@Controller("mobile/sync")
@ApiTags("mobile-device-sync")
@UseGuards(DeviceAuthGuard)
@ApiBearerAuth()
export class DeviceSyncController {
  constructor(
    private readonly devices: MobileDeviceService,
    private readonly mobileSync: MobileSyncService,
    private readonly catalogs: MobileSyncCatalogService,
  ) {}

  @Get("bootstrap")
  bootstrap(@Req() req: any, @Query() query: MobileBootstrapQueryDto) {
    return this.devices.buildBootstrap(
      req.user as DeviceSyncPrincipal,
      query.cursor,
    );
  }

  @Post("outbox")
  @HttpCode(200)
  async pushOutbox(@Req() req: any, @Body() dto: PushMobileSyncEventsDto) {
    const principal = req.user as DeviceSyncPrincipal;
    if (dto.events.some((event) => !Number.isInteger(event.actorUserId))) {
      throw new BadRequestException(
        "actorUserId é obrigatório no upload autenticado pelo dispositivo.",
      );
    }

    const response = await this.mobileSync.pushDeviceEvents(dto, (event) =>
      this.devices.resolveEventActor(principal, {
        actorUserId: event.actorUserId!,
        storeId: event.storeId,
        deviceId: event.deviceId,
        authorizationRevision: event.authorizationRevision,
        eventType: event.eventType,
      }),
    );
    await this.devices.touchSync(principal.deviceId, {
      eventsCount: dto.events.length,
      actorUserIds: Array.from(
        new Set(
          dto.events.map((event) => event.actorUserId).filter(Number.isInteger),
        ),
      ),
      summary: response.summary,
    });
    return response;
  }

  @Post("catalog/pull")
  @HttpCode(200)
  async pullCatalog(@Req() req: any, @Body() dto: PullMobileSyncCatalogDto) {
    const principal = req.user as DeviceSyncPrincipal;
    this.devices.assertStoreInDeviceScope(principal, dto.storeId);
    const response = await this.catalogs.pullCatalog(
      {
        id: 0,
        email: "device-sync",
        permissions: [],
        codigoUsuarioVrMaster: 0,
      },
      dto,
    );
    await this.devices.touchSync(principal.deviceId, {
      domain: dto.domain,
      storeId: dto.storeId,
      itemsCount: response.items.length,
    });
    return response;
  }
}
