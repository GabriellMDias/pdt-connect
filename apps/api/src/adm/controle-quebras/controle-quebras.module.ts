import { Module } from "@nestjs/common";
import { PermissionsModule } from "src/config/permissions/permissions.module";
import { PgModule } from "src/db/pg/pg.module";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { ControleQuebrasController } from "./controle-quebras.controller";
import { ControleQuebrasService } from "./controle-quebras.service";

@Module({
  controllers: [ControleQuebrasController],
  providers: [ControleQuebrasService],
  imports: [PgModule, PermissionsModule, PrismaModule],
})
export class ControleQuebrasModule {}
