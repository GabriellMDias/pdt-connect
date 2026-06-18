import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/db/prisma/prisma.module';
import { PgModule } from 'src/db/pg/pg.module';

import { AnalysisController } from './analysis.controller';
import { SpedService } from './sped.service';
import { StockAnalysisService } from './stock-analysis.service';
import { AccountingReconcService } from './accounting-reconc.service';
import { AnalysisService } from './analysis.service';
import { SpedStorageService } from './sped-storage.service';
import { SpedShadowItemPredicateService } from './sped-shadow-item-predicate.service';

@Module({
  imports: [PrismaModule, PgModule],
  controllers: [AnalysisController],
  providers: [
    AnalysisService,
    SpedService,
    SpedStorageService,
    SpedShadowItemPredicateService,
    StockAnalysisService,
    AccountingReconcService,
  ],
})
export class AnalysisModule {}
