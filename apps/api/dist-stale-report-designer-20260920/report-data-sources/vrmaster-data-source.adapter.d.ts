import { PoolClient } from "pg";
import { PgService } from "src/db/pg/pg.service";
import { PostgresCatalogAdapter } from "./postgres-catalog.adapter";
export declare class VrMasterDataSourceAdapter extends PostgresCatalogAdapter {
    private readonly pg;
    readonly source: "VRMASTER";
    protected readonly allowedSchemas: string[];
    constructor(pg: PgService);
    protected withClient<T>(callback: (client: PoolClient) => Promise<T>): Promise<T>;
}
