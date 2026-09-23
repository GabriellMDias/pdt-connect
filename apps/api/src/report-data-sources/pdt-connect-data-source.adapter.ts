import {
  Injectable,
  OnModuleDestroy,
  ServiceUnavailableException,
} from "@nestjs/common";
import { DataDictionarySource } from "@prisma/client";
import { Pool, PoolClient } from "pg";
import { PostgresCatalogAdapter } from "./postgres-catalog.adapter";
import {
  parseAllowedSchemas,
  sanitizePostgresConnectionString,
} from "./postgres-introspection.utils";

@Injectable()
export class PdtConnectDataSourceAdapter
  extends PostgresCatalogAdapter
  implements OnModuleDestroy
{
  readonly source = DataDictionarySource.PDT_CONNECT;

  protected readonly allowedSchemas = parseAllowedSchemas(
    process.env.DATA_DICTIONARY_PDT_CONNECT_SCHEMAS,
    ["public"],
  );

  private readonly pool: Pool | null;

  constructor() {
    super();
    const raw =
      process.env.REPORT_PDT_CONNECT_DATABASE_URL ?? process.env.DATABASE_URL;
    this.pool = raw
      ? new Pool({
          connectionString: sanitizePostgresConnectionString(raw),
          application_name: "pdt-connect-data-dictionary",
          max: 3,
        })
      : null;
  }

  async onModuleDestroy() {
    await this.pool?.end();
  }

  protected async withClient<T>(
    callback: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    if (!this.pool) {
      throw new ServiceUnavailableException(
        "DATABASE_URL não configurado para introspecção do PDT Connect.",
      );
    }

    const client = await this.pool.connect();
    try {
      return await callback(client);
    } finally {
      client.release();
    }
  }
}
