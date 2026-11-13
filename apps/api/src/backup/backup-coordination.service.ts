import {
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from "@nestjs/common";
import { AsyncLocalStorage } from "node:async_hooks";
import { Pool } from "pg";

// Locks live on the MAIN database. Sessions are released automatically after a crash.
const NS = 764_903;
type Lease = { release(): Promise<void> };

@Injectable()
export class BackupCoordinationService implements OnModuleDestroy {
  private readonly logger = new Logger(BackupCoordinationService.name);
  private pool?: Pool;
  private readonly scope = new AsyncLocalStorage<Lease>();

  private connectionPool() {
    if (this.pool) return this.pool;
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 40,
      connectionTimeoutMillis: 15_000,
      application_name: "pdt-backup-coordination",
    });
    // pg discards the broken idle client. Handle the event so it cannot
    // terminate the HTTP process when the primary database disconnects.
    this.pool.on("error", () => {
      this.logger.warn("Conexão ociosa do pool de manutenção de backup perdida.");
    });
    return this.pool;
  }

  async withShared<T>(action: () => Promise<T>): Promise<T> {
    if (this.scope.getStore()) return action();
    const client = await this.connectionPool().connect();
    let released = false;
    const lease: Lease = {
      release: async () => {
        if (released) return;
        released = true;
        try {
          await client.query("SELECT pg_advisory_unlock_all()");
          client.release();
        } catch {
          client.release(true);
        }
      },
    };
    try {
      const intent = await client.query(
        "SELECT pg_try_advisory_lock_shared($1, 1) AS ok",
        [NS],
      );
      if (!intent.rows[0]?.ok)
        throw new ServiceUnavailableException(
          "Backup em preparação. Tente novamente em instantes.",
        );
      await client.query("SELECT pg_advisory_lock_shared($1, 2)", [NS]);
      await client.query("SELECT pg_advisory_unlock_shared($1, 1)", [NS]);
      return await this.scope.run(lease, action);
    } finally {
      await lease.release();
    }
  }

  async withExclusive<T>(action: () => Promise<T>): Promise<T> {
    // Manual backup runs inside an HTTP/job lease. Release it before upgrading.
    await this.scope.getStore()?.release();
    const client = await this.connectionPool().connect();
    try {
      const intent = await client.query(
        "SELECT pg_try_advisory_lock($1, 1) AS ok",
        [NS],
      );
      if (!intent.rows[0]?.ok)
        throw new ServiceUnavailableException(
          "Outro backup ou restauração está em andamento.",
        );
      await client.query("SET statement_timeout = '120s'");
      await client.query("SELECT pg_advisory_lock($1, 2)", [NS]);
      await client.query("SET statement_timeout = 0");
      return await action();
    } finally {
      client.release(true);
    }
  }

  async onModuleDestroy() {
    await this.pool?.end();
  }
}
