import { Module } from "@nestjs/common";
import { PgModule } from "src/db/pg/pg.module";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { FiscalIntegrationModule } from "src/fiscal/integration/fiscal-integration.module";
import { StockMovementModule } from "src/stock-movement/stock-movement.module";
import { ConsumoController } from "./consumo.controller";
import { ConsumoService } from "./consumo.service";

@Module({
  controllers: [ConsumoController],
  imports: [PgModule, PrismaModule, FiscalIntegrationModule, StockMovementModule],
  providers: [ConsumoService],
  exports: [ConsumoService],
})
export class ConsumoModule {}
