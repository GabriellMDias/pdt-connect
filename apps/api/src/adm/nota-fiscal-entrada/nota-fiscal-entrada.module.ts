import { Module } from "@nestjs/common";
import { PgModule } from "src/db/pg/pg.module";
import { StockMovementModule } from "src/stock-movement/stock-movement.module";
import { NotaFiscalEntradaService } from "./nota-fiscal-entrada.service";

@Module({
  imports: [PgModule, StockMovementModule],
  providers: [NotaFiscalEntradaService],
  exports: [NotaFiscalEntradaService],
})
export class NotaFiscalEntradaModule {}
