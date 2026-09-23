import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Client, QueryResult } from "pg";
import type { DatabaseConnection } from "@prisma/client";
import { ConnectionSecretService } from "./connection-secret.service";

export interface ExternalPostgresConnectionOptions {
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  sslMode?: string | null;
}

@Injectable()
export class ExternalPostgresService {
  constructor(
    private readonly configService: ConfigService,
    private readonly connectionSecrets: ConnectionSecretService
  ) {}

  async testConnection(connection: ExternalPostgresConnectionOptions) {
    const result = await this.query(connection, "select 1 as ok", []);
    return result.rows[0]?.ok === 1;
  }

  async query<T extends Record<string, unknown> = Record<string, unknown>>(
    connection: ExternalPostgresConnectionOptions,
    text: string,
    values: unknown[] = [],
    options: { statementTimeoutMs?: number } = {}
  ): Promise<QueryResult<T>> {
    return this.withClient(
      connection,
      (client) => client.query<T>(text, values),
      options
    );
  }

  async withClient<T>(
    connection: ExternalPostgresConnectionOptions | DatabaseConnection,
    operation: (client: Client) => Promise<T>,
    options: { statementTimeoutMs?: number } = {}
  ): Promise<T> {
    // POC: use one short-lived client per operation. Production should use a
    // bounded, managed pool with eviction and per-tenant quotas.
    const client = new Client({
      host: connection.host,
      port: connection.port,
      database: connection.database,
      user: connection.username,
      password: this.connectionSecrets.revealForConnection(connection.password),
      ssl: connection.sslMode && connection.sslMode !== "disable" ? { rejectUnauthorized: false } : undefined,
      connectionTimeoutMillis: this.configService.get<number>("PG_CONNECTION_TIMEOUT_MS") ?? 10000
    });

    let connected = false;
    let transactionStarted = false;
    try {
      await client.connect();
      connected = true;
      await client.query("begin read only");
      transactionStarted = true;
      await client.query("select set_config('statement_timeout', $1, true)", [
        `${options.statementTimeoutMs ?? this.configService.get<number>("SQL_STATEMENT_TIMEOUT_MS") ?? 30000}ms`
      ]);
      return await operation(client);
    } finally {
      if (transactionStarted) {
        await client.query("rollback").catch(() => undefined);
      }
      if (connected) {
        await client.end().catch(() => undefined);
      } else {
        client.end().catch(() => undefined);
      }
    }
  }
}
