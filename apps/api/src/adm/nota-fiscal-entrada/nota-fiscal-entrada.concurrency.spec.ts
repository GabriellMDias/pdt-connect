import type { QueryExecutor } from "src/stock-movement/stock-movement.types";
import { TransactionLogService } from "src/stock-movement/transaction-log.service";
import {
  NotaFiscalEntradaService,
  RegisterNotaFiscalEntradaInput,
} from "./nota-fiscal-entrada.service";

class AsyncMutex {
  private tail = Promise.resolve();

  async acquire(): Promise<() => void> {
    const previous = this.tail;
    let release = () => undefined;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.tail = previous.then(() => current);
    await previous;
    return release;
  }
}

type CollectorRow = {
  id: number;
  storeId: number;
  productId: number;
  supplierId: null;
  password: number;
  quantity: number;
};

type LogRow = {
  storeId: number;
  productId: number;
  formId: number;
};

type IncomingInvoiceTransaction = {
  releases: Array<() => void>;
  collectorWrites: Map<string, CollectorRow>;
  logs: LogRow[];
};

class IncomingInvoiceDatabaseHarness {
  readonly collectors = new Map<string, CollectorRow>();
  readonly logs: LogRow[] = [];
  insertCount = 0;
  updateCount = 0;

  private nextCollectorId = 1;
  private advisoryAttempts = 0;
  private releaseAdvisoryAttempts = () => undefined;
  private readonly bothAdvisoryAttempts = new Promise<void>((resolve) => {
    this.releaseAdvisoryAttempts = resolve;
  });
  private readonly advisoryLocks = new Map<string, AsyncMutex>();

  async transaction<T>(
    callback: (client: QueryExecutor) => Promise<T>,
  ): Promise<T> {
    const transaction: IncomingInvoiceTransaction = {
      releases: [],
      collectorWrites: new Map(),
      logs: [],
    };
    const client = {
      query: (sql: string, params?: readonly unknown[]) =>
        this.query(transaction, sql, params ?? []),
    } as unknown as QueryExecutor;

    try {
      const result = await callback(client);
      for (const [key, row] of transaction.collectorWrites) {
        this.collectors.set(key, row);
      }
      this.logs.push(...transaction.logs);
      return result;
    } finally {
      for (const release of transaction.releases.reverse()) release();
    }
  }

  private async query(
    transaction: IncomingInvoiceTransaction,
    sql: string,
    params: readonly unknown[],
  ): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
    if (sql.includes("pg_advisory_xact_lock")) {
      this.advisoryAttempts += 1;
      if (this.advisoryAttempts === 2) this.releaseAdvisoryAttempts();
      await this.bothAdvisoryAttempts;

      const lockKey = String(params[0]);
      const mutex = this.advisoryLocks.get(lockKey) ?? new AsyncMutex();
      this.advisoryLocks.set(lockKey, mutex);
      transaction.releases.push(await mutex.acquire());
      return { rows: [{ pg_advisory_xact_lock: null }], rowCount: 1 };
    }

    if (sql.includes("FROM public.notaentradacoletor")) {
      const key = this.collectorKey(
        Number(params[0]),
        Number(params[1]),
        Number(params[2]),
      );
      const row =
        transaction.collectorWrites.get(key) ?? this.collectors.get(key);
      return row
        ? { rows: [{ id: row.id }], rowCount: 1 }
        : { rows: [], rowCount: 0 };
    }

    if (sql.includes("UPDATE public.notaentradacoletor")) {
      const collectorId = Number(params[5]);
      const current = this.findCollectorById(transaction, collectorId);
      if (!current) return { rows: [], rowCount: 0 };

      const updated = {
        ...current,
        quantity: current.quantity + Number(params[0]),
      };
      transaction.collectorWrites.set(
        this.collectorKey(updated.storeId, updated.productId, updated.password),
        updated,
      );
      this.updateCount += 1;
      return { rows: [{ id: collectorId }], rowCount: 1 };
    }

    if (sql.includes("INSERT INTO public.notaentradacoletor (")) {
      const row: CollectorRow = {
        id: this.nextCollectorId,
        storeId: Number(params[0]),
        productId: Number(params[1]),
        supplierId: null,
        password: Number(params[2]),
        quantity: Number(params[3]),
      };
      this.nextCollectorId += 1;
      const key = this.collectorKey(row.storeId, row.productId, row.password);
      if (transaction.collectorWrites.has(key) || this.collectors.has(key)) {
        throw new Error("duplicate_null_supplier_collector");
      }
      transaction.collectorWrites.set(key, row);
      this.insertCount += 1;
      return { rows: [{ id: row.id }], rowCount: 1 };
    }

    if (sql.includes("INSERT INTO logtransacao")) {
      transaction.logs.push({
        storeId: Number(params[0]),
        productId: Number(params[1]),
        formId: Number(params[2]),
      });
      return { rows: [], rowCount: 1 };
    }

    throw new Error(`unexpected_query:${sql}`);
  }

  private findCollectorById(
    transaction: IncomingInvoiceTransaction,
    collectorId: number,
  ): CollectorRow | null {
    for (const row of transaction.collectorWrites.values()) {
      if (row.id === collectorId) return row;
    }
    for (const row of this.collectors.values()) {
      if (row.id === collectorId) return row;
    }
    return null;
  }

  private collectorKey(
    storeId: number,
    productId: number,
    password: number,
  ): string {
    return `${storeId}:${productId}:${password}:CURRENT_DATE`;
  }
}

function input(total: number): RegisterNotaFiscalEntradaInput {
  return {
    storeId: 3,
    codigoUsuarioVrMaster: 501,
    password: 7,
    palletQuantity: null,
    appVersion: "2.7.0",
    items: [
      {
        productId: 20,
        quantity: total,
        total,
        packageQuantity: 10,
        boxWeight: 0,
        temperature: null,
        validities: [],
      },
    ],
  };
}

describe("NotaFiscalEntradaService concorrente", () => {
  it("serializa duas gravações da mesma chave com fornecedor nulo", async () => {
    const database = new IncomingInvoiceDatabaseHarness();
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );

    await Promise.all([
      database.transaction((client) =>
        service.registerConference(input(2), client),
      ),
      database.transaction((client) =>
        service.registerConference(input(3), client),
      ),
    ]);

    expect([...database.collectors.values()]).toEqual([
      expect.objectContaining({
        storeId: 3,
        productId: 20,
        supplierId: null,
        password: 7,
        quantity: 5,
      }),
    ]);
    expect(database.insertCount).toBe(1);
    expect(database.updateCount).toBe(1);
    expect(database.logs).toEqual([
      { storeId: 3, productId: 20, formId: 698 },
      { storeId: 3, productId: 20, formId: 698 },
    ]);
  });
});
