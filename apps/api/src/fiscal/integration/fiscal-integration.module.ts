import { Module } from '@nestjs/common';
import { PgModule } from 'src/db/pg/pg.module';
import { FiscalIntegrationStatusService } from './fiscal-integration-status.service';

@Module({
  imports: [PgModule],
  providers: [FiscalIntegrationStatusService],
  exports: [FiscalIntegrationStatusService],
})
export class FiscalIntegrationModule {}
