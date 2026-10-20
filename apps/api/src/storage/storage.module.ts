import { Module } from "@nestjs/common";
import { PrismaModule } from "../db/prisma/prisma.module";
import { StorageUsageService } from "./storage-usage.service";
import { StorageController } from "./storage.controller";
import { StorageActivationService } from "./storage-activation.service";
import { StorageFilesService } from "./storage-files.service";
import { StorageFilesController } from "./storage-files.controller";
import { MulterModule } from "@nestjs/platform-express";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { managedUploadOptions } from "./storage-upload";

@Module({
  imports: [
    PrismaModule,
    MulterModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: managedUploadOptions,
    }),
  ],
  providers: [
    StorageUsageService,
    StorageActivationService,
    StorageFilesService,
  ],
  controllers: [StorageController, StorageFilesController],
})
export class StorageModule {}
