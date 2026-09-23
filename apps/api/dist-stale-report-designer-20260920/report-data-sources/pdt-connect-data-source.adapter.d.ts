import { OnModuleDestroy } from "@nestjs/common";
import { PoolClient } from "pg";
import { PostgresCatalogAdapter } from "./postgres-catalog.adapter";
export declare class PdtConnectDataSourceAdapter extends PostgresCatalogAdapter implements OnModuleDestroy {
    readonly source: "PDT_CONNECT";
    protected readonly allowedSchemas: string[];
    private readonly pool;
    constructor();
    onModuleDestroy(): Promise<void>;
    protected withClient<T>(callback: (client: PoolClient) => Promise<T>): Promise<T>;
}
