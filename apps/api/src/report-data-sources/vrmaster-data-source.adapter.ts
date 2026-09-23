import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { DataDictionarySource } from "@prisma/client";
import { Pool, PoolClient } from "pg";
import { PgService } from "src/db/pg/pg.service";
import { PostgresCatalogAdapter } from "./postgres-catalog.adapter";
import {
  parseAllowedSchemas,
  sanitizePostgresConnectionString,
} from "./postgres-introspection.utils";

@Injectable()
export class VrMasterDataSourceAdapter
  extends PostgresCatalogAdapter
  implements OnModuleDestroy
{
  readonly source = DataDictionarySource.VRMASTER;

  protected readonly allowedSchemas = parseAllowedSchemas(
    process.env.DATA_DICTIONARY_VRMASTER_SCHEMAS,
    ["public", "pdtconnect"],
  );

  private readonly reportPool: Pool | null;

  constructor(private readonly pg: PgService) {
    super();
    const raw = process.env.REPORT_VRMASTER_DATABASE_URL;
    this.reportPool = raw
      ? new Pool({
          connectionString: sanitizePostgresConnectionString(raw),
          application_name: "pdt-connect-report-vrmaster",
          max: 3,
        })
      : null;
  }

  async onModuleDestroy() {
    await this.reportPool?.end();
  }

  protected withClient<T>(
    callback: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    if (!this.reportPool) return this.pg.withClient(callback);
    return this.reportPool.connect().then(async (client) => {
      try {
        return await callback(client);
      } finally {
        client.release();
      }
    });
  }
}
