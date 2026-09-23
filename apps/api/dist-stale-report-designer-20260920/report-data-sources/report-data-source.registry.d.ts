import { DataDictionarySource } from "@prisma/client";
import { PdtConnectDataSourceAdapter } from "./pdt-connect-data-source.adapter";
import { ReportDataSourceAdapter } from "./report-data-source.types";
import { VrMasterDataSourceAdapter } from "./vrmaster-data-source.adapter";
export declare class ReportDataSourceRegistry {
    private readonly adapters;
    constructor(vrMaster: VrMasterDataSourceAdapter, pdtConnect: PdtConnectDataSourceAdapter);
    get(source: DataDictionarySource): ReportDataSourceAdapter;
}
