import { Module } from "@nestjs/common";
import { PgModule } from "src/db/pg/pg.module";
import { PdtConnectDataSourceAdapter } from "./pdt-connect-data-source.adapter";
import { ReportDataSourceRegistry } from "./report-data-source.registry";
import { VrMasterDataSourceAdapter } from "./vrmaster-data-source.adapter";

@Module({
  imports: [PgModule],
  providers: [
    VrMasterDataSourceAdapter,
    PdtConnectDataSourceAdapter,
    ReportDataSourceRegistry,
  ],
  exports: [ReportDataSourceRegistry],
})
export class ReportDataSourcesModule {}
