import { Module } from "@nestjs/common";
import { PermissionsModule } from "src/config/permissions/permissions.module";
import { PgModule } from "src/db/pg/pg.module";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { VendaDiariaCentroCustoController } from "./venda-diaria-centro-custo.controller";
import { VendaDiariaCentroCustoService } from "./venda-diaria-centro-custo.service";

@Module({
  controllers: [VendaDiariaCentroCustoController],
  providers: [VendaDiariaCentroCustoService],
  imports: [PgModule, PermissionsModule, PrismaModule],
})
export class VendaDiariaCentroCustoModule {}
