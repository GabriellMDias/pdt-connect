import { Module } from "@nestjs/common";
import { PgModule } from "src/db/pg/pg.module";
import { StockMovementModule } from "src/stock-movement/stock-movement.module";
import { NotaFiscalSaidaService } from "./nota-fiscal-saida.service";

@Module({
  imports: [PgModule, StockMovementModule],
  providers: [NotaFiscalSaidaService],
  exports: [NotaFiscalSaidaService],
})
export class NotaFiscalSaidaModule {}
