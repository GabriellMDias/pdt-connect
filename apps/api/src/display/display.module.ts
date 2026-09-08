import { Module } from "@nestjs/common";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { DisplayMediaModule } from "src/display-media/display-media.module";
import { DisplayWeatherModule } from "src/display-weather/display-weather.module";
import { DisplayAdminController } from "./display-admin.controller";
import { DisplayAuthGuard } from "./display-auth.guard";
import { DisplayController } from "./display.controller";
import { DisplayPairingRateLimitGuard } from "./display-pairing-rate-limit.guard";
import { DisplayService } from "./display.service";
import { DisplayPlaylistController } from "./display-playlist.controller";
import { DisplayPlaylistService } from "./display-playlist.service";
import { DisplayContentController } from "./display-content.controller";
import { DisplayContentService } from "./display-content.service";
import { DisplayProductListingAssignmentController } from "./display-product-listing.controller";
import { DisplayProductListingAssignmentService } from "./display-product-listing.service";
import { DisplayProductListingModule } from "src/display-product-listing/display-product-listing.module";
import { MobileUpdatesModule } from "src/mobile-updates/mobile-updates.module";

@Module({
  imports: [
    PrismaModule,
    DisplayMediaModule,
    DisplayWeatherModule,
    DisplayProductListingModule,
    MobileUpdatesModule,
  ],
  controllers: [
    DisplayController,
    DisplayAdminController,
    DisplayPlaylistController,
    DisplayProductListingAssignmentController,
    DisplayContentController,
  ],
  providers: [
    DisplayService,
    DisplayPlaylistService,
    DisplayProductListingAssignmentService,
    DisplayAuthGuard,
    DisplayPairingRateLimitGuard,
    DisplayContentService,
  ],
  exports: [DisplayService],
})
export class DisplayModule {}
