import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/db/prisma/prisma.module';
import { PgModule } from 'src/db/pg/pg.module';

import { AnalysisController } from './analysis.controller';
import { SpedAnalysisGroupsController } from './sped-analysis-groups.controller';
import { SpedRulesController } from './sped-rules.controller';
import { SpedService } from './sped.service';
import { StockAnalysisService } from './stock-analysis.service';
import { AccountingReconcService } from './accounting-reconc.service';
import { AnalysisService } from './analysis.service';
import { SpedStorageService } from './sped-storage.service';
import { SpedOfficialItemPredicateService } from './sped-official-item-predicate.service';
import { SpedShadowItemPredicateService } from './sped-shadow-item-predicate.service';
import { SpedRuleAuditService } from './sped-rule-audit.service';
import { SpedRuleTestRunService } from './sped-rule-test-run.service';
import { SpedRuleValidationService } from './sped-rule-validation.service';
import { SpedRulesService } from './sped-rules.service';
import { SpedFileContextService } from './sped-file-context.service';
import { SpedAnalysisGroupsService } from './sped-analysis-groups.service';
import { SpedEffectiveAnalysisCatalogService } from './sped-effective-analysis-catalog.service';

@Module({
  imports: [PrismaModule, PgModule],
  controllers: [
    AnalysisController,
    SpedAnalysisGroupsController,
    SpedRulesController,
  ],
  providers: [
    AnalysisService,
    SpedAnalysisGroupsService,
    SpedRulesService,
    SpedRuleValidationService,
    SpedRuleAuditService,
    SpedRuleTestRunService,
    SpedFileContextService,
    SpedEffectiveAnalysisCatalogService,
    SpedService,
    SpedStorageService,
    SpedOfficialItemPredicateService,
    SpedShadowItemPredicateService,
    StockAnalysisService,
    AccountingReconcService,
  ],
})
export class AnalysisModule {}
