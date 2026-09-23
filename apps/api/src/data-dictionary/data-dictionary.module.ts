import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/db/prisma/prisma.module';
import { ReportDataSourcesModule } from 'src/report-data-sources/report-data-sources.module';
import { DataDictionaryController } from './data-dictionary.controller';
import { DataDictionaryIntrospectionService } from './data-dictionary-introspection.service';
import { DataDictionaryService } from './data-dictionary.service';
import { DataDictionaryRelationsService } from './data-dictionary-relations.service';
import { PrismaDictionarySyncService } from './prisma-dictionary-sync.service';

@Module({
  imports: [PrismaModule, ReportDataSourcesModule],
  controllers: [DataDictionaryController],
  providers: [DataDictionaryService, DataDictionaryIntrospectionService, DataDictionaryRelationsService, PrismaDictionarySyncService],
  exports: [DataDictionaryService],
})
export class DataDictionaryModule {}
