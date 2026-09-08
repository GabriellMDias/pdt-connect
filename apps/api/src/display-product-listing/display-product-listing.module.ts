import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { PgModule } from "src/db/pg/pg.module";
import { DisplayProductImageService } from "./display-product-image.service";
import {
  DisplayProductImageStorage,
  FilesystemDisplayProductImageStorage,
} from "./display-product-image.storage";
import { DisplayProductListingController } from "./display-product-listing.controller";
import { DisplayProductListingService } from "./display-product-listing.service";
import { DisplayProductSnapshotService } from "./display-product-snapshot.service";

@Module({
  imports: [PrismaModule, PgModule, HttpModule],
  controllers: [DisplayProductListingController],
  providers: [
    DisplayProductListingService,
    DisplayProductImageService,
    DisplayProductSnapshotService,
    {
      provide: DisplayProductImageStorage,
      useClass: FilesystemDisplayProductImageStorage,
    },
  ],
  exports: [DisplayProductImageService, DisplayProductSnapshotService],
})
export class DisplayProductListingModule {}
