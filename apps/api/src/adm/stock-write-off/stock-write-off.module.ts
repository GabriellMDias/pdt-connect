import { Module } from "@nestjs/common";
import { PgModule } from "src/db/pg/pg.module";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { StockMovementModule } from "src/stock-movement/stock-movement.module";
import { StockWriteOffService } from "./stock-write-off.service";

@Module({
  imports: [PgModule, PrismaModule, StockMovementModule],
  providers: [StockWriteOffService],
  exports: [StockWriteOffService],
})
export class StockWriteOffModule {}
