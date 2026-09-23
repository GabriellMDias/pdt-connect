import { BadRequestException, Injectable } from "@nestjs/common";
import { DataDictionarySource } from "@prisma/client";
import { PdtConnectDataSourceAdapter } from "./pdt-connect-data-source.adapter";
import { ReportDataSourceAdapter } from "./report-data-source.types";
import { VrMasterDataSourceAdapter } from "./vrmaster-data-source.adapter";

@Injectable()
export class ReportDataSourceRegistry {
  private readonly adapters: Map<DataDictionarySource, ReportDataSourceAdapter>;

  constructor(
    vrMaster: VrMasterDataSourceAdapter,
    pdtConnect: PdtConnectDataSourceAdapter,
  ) {
    this.adapters = new Map<DataDictionarySource, ReportDataSourceAdapter>([
      [vrMaster.source, vrMaster],
      [pdtConnect.source, pdtConnect],
    ]);
  }

  get(source: DataDictionarySource): ReportDataSourceAdapter {
    const adapter = this.adapters.get(source);
    if (!adapter) {
      throw new BadRequestException("Fonte de dados não suportada.");
    }
    return adapter;
  }
}
