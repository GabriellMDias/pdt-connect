import { Module } from "@nestjs/common";
import { PermissionsModule } from "src/config/permissions/permissions.module";
import { PgModule } from "src/db/pg/pg.module";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { FinanceiroFluxoMensalController } from "./fluxo-mensal.controller";
import { FinanceiroFluxoMensalService } from "./fluxo-mensal.service";

@Module({
  imports: [PgModule, PrismaModule, PermissionsModule],
  controllers: [FinanceiroFluxoMensalController],
  providers: [FinanceiroFluxoMensalService],
})
export class FinanceiroFluxoMensalModule {}
