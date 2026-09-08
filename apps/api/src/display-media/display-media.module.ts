import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { MulterModule } from "@nestjs/platform-express";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { createDisplayMediaMulterOptions } from "./display-media.config";
import { DisplayMediaController } from "./display-media.controller";
import { DisplayMediaService } from "./display-media.service";
import {
  DisplayMediaStorage,
  FilesystemDisplayMediaStorage,
} from "./display-media.storage";

@Module({
  imports: [
    PrismaModule,
    MulterModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: createDisplayMediaMulterOptions,
    }),
  ],
  controllers: [DisplayMediaController],
  providers: [
    DisplayMediaService,
    {
      provide: DisplayMediaStorage,
      useClass: FilesystemDisplayMediaStorage,
    },
  ],
  exports: [DisplayMediaService, DisplayMediaStorage],
})
export class DisplayMediaModule {}
