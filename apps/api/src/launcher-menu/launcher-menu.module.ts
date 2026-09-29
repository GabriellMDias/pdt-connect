import { Module } from "@nestjs/common";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { LauncherMenuController } from "./launcher-menu.controller";
import { LauncherMenuService } from "./launcher-menu.service";

@Module({
  imports: [PrismaModule],
  controllers: [LauncherMenuController],
  providers: [LauncherMenuService],
  exports: [LauncherMenuService],
})
export class LauncherMenuModule {}
