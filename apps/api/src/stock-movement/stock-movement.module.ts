import { Module } from "@nestjs/common";
import { PgModule } from "src/db/pg/pg.module";
import { ProductAssociationResolverService } from "./product-association-resolver.service";
import { StockFreezeResolverService } from "./stock-freeze-resolver.service";
import { StockMovementService } from "./stock-movement.service";
import { TerminalIpResolverService } from "./terminal-ip-resolver.service";
import { TransactionLogService } from "./transaction-log.service";

@Module({
  imports: [PgModule],
  providers: [
    ProductAssociationResolverService,
    StockFreezeResolverService,
    StockMovementService,
    TerminalIpResolverService,
    TransactionLogService,
  ],
  exports: [
    ProductAssociationResolverService,
    StockFreezeResolverService,
    StockMovementService,
    TerminalIpResolverService,
    TransactionLogService,
  ],
})
export class StockMovementModule {}
