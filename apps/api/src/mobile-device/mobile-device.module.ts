import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { PgModule } from "src/db/pg/pg.module";
import { MobileSyncModule } from "src/mobile-sync/mobile-sync.module";
import { StockWriteOffModule } from "src/adm/stock-write-off/stock-write-off.module";
import { DeviceAuthGuard } from "./device-auth.guard";
import { DeviceRegistrationRateLimitGuard } from "./device-registration-rate-limit.guard";
import { DeviceJwtStrategy } from "./device-jwt.strategy";
import { DeviceSyncController } from "./device-sync.controller";
import { MobileDeviceController } from "./mobile-device.controller";
import { MobileDeviceAdminController } from "./mobile-device-admin.controller";
import { MobileDeviceAdminService } from "./mobile-device-admin.service";
import { MobileDeviceService } from "./mobile-device.service";

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    PgModule,
    PassportModule,
    MobileSyncModule,
    StockWriteOffModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret:
          config.get<string>("MOBILE_DEVICE_JWT_SECRET") ??
          config.get<string>("JWT_SECRET"),
      }),
    }),
  ],
  controllers: [
    MobileDeviceController,
    DeviceSyncController,
    MobileDeviceAdminController,
  ],
  providers: [
    MobileDeviceService,
    MobileDeviceAdminService,
    DeviceJwtStrategy,
    DeviceAuthGuard,
    DeviceRegistrationRateLimitGuard,
  ],
  exports: [MobileDeviceService],
})
export class MobileDeviceModule {}
