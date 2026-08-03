import { BadRequestException } from "@nestjs/common";
import type { QueryExecutor } from "src/stock-movement/stock-movement.types";
import { TransactionLogService } from "src/stock-movement/transaction-log.service";
import { BalancoService } from "./balanco.service";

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

class AsyncReadWriteLock {
  private readers = 0;
  private writer = false;
  private readonly readersQueue: Array<(release: () => void) => void> = [];
  private readonly writersQueue: Array<(release: () => void) => void> = [];

  acquireRead(): Promise<() => void> {
    return new Promise((resolve) => {
      if (!this.writer && this.writersQueue.length === 0) {
        this.readers += 1;
        resolve(() => this.releaseRead());
        return;
      }
      this.readersQueue.push(resolve);
    });
  }

  acquireWrite(): Promise<() => void> {
    return new Promise((resolve) => {
      if (!this.writer && this.readers === 0) {
        this.writer = true;
        resolve(() => this.releaseWrite());
        return;
      }
      this.writersQueue.push(resolve);
    });
  }

  private releaseRead(): void {
    this.readers -= 1;
    if (this.readers === 0) this.drain();
  }

  private releaseWrite(): void {
    this.writer = false;
    this.drain();
  }

  private drain(): void {
    if (this.writer || this.readers > 0) return;
    const writer = this.writersQueue.shift();
    if (writer) {
      this.writer = true;
      writer(() => this.releaseWrite());
      return;
    }
    while (this.readersQueue.length > 0) {
      const reader = this.readersQueue.shift()!;
      this.readers += 1;
      reader(() => this.releaseRead());
    }
  }
}

type BalanceTransaction = {
  releases: Array<() => void>;
  quantities: Map<string, number>;
};

class BalanceDatabaseHarness {
  readonly quantities = new Map<string, number>();
  readonly headers = new Map<number, { storeId: number; status: number }>([
    [77, { storeId: 1, status: 0 }],
  ]);
  insertCount = 0;
  updateCount = 0;
  afterAdvisoryLock?: (key: string) => Promise<void>;

  private readonly advisoryLocks = new Map<string, AsyncMutex>();
  private readonly headerLocks = new Map<number, AsyncReadWriteLock>();

  async transaction<T>(callback: (client: QueryExecutor) => Promise<T>): Promise<T> {
    const transaction: BalanceTransaction = {
      releases: [],
      quantities: new Map(),
    };
    const client = {
      query: (sql: string, params?: readonly unknown[]) =>
        this.query(transaction, sql, params ?? []),
    } as unknown as QueryExecutor;
    try {
      const result = await callback(client);
      for (const [key, quantity] of transaction.quantities) {
        this.quantities.set(key, quantity);
      }
      return result;
    } finally {
      for (const release of transaction.releases.reverse()) release();
    }
  }

  async finalize(balanceId: number): Promise<void> {
    const lock = this.headerLocks.get(balanceId) ?? new AsyncReadWriteLock();
    this.headerLocks.set(balanceId, lock);
    const release = await lock.acquireWrite();
    try {
      const header = this.headers.get(balanceId);
      if (!header) throw new Error("balance_not_found");
      this.headers.set(balanceId, { ...header, status: 1 });
    } finally {
      release();
    }
  }

  private async query(
    transaction: BalanceTransaction,
    sql: string,
    params: readonly unknown[],
  ): Promise<{ rows: any[]; rowCount: number }> {
    if (sql.includes("pg_advisory_xact_lock")) {
      const key = String(params[0]);
      const mutex = this.advisoryLocks.get(key) ?? new AsyncMutex();
      this.advisoryLocks.set(key, mutex);
      transaction.releases.push(await mutex.acquire());
      await this.afterAdvisoryLock?.(key);
      return { rows: [{ pg_advisory_xact_lock: null }], rowCount: 1 };
    }

    if (sql.includes("FROM balanco b")) {
      const balanceId = Number(params[0]);
      const storeId = Number(params[1]);
      const lock = this.headerLocks.get(balanceId) ?? new AsyncReadWriteLock();
      this.headerLocks.set(balanceId, lock);
      transaction.releases.push(await lock.acquireRead());
      const header = this.headers.get(balanceId);
      if (!header || header.storeId !== storeId) return { rows: [], rowCount: 0 };
      return {
        rows: [
          {
            id: balanceId,
            description: "Balanco Rotativo",
            stock_label: "Loja",
            status_code: header.status,
          },
        ],
        rowCount: 1,
      };
    }

    if (sql.includes("FROM produto p")) {
      const productId = Number(params[0]);
      return {
        rows: [
          {
            id: productId,
            description: `Produto ${productId}`,
            active_status: true,
            cost_without_tax: 5,
            cost_with_tax: 6,
            average_cost_without_tax: 5,
            average_cost_with_tax: 6,
          },
        ],
        rowCount: 1,
      };
    }

    if (sql.includes("FROM balancoestoque")) {
      const key = this.itemKey(Number(params[0]), Number(params[1]));
      const quantity = transaction.quantities.get(key) ?? this.quantities.get(key);
      return quantity == null
        ? { rows: [], rowCount: 0 }
        : { rows: [{ quantity }], rowCount: 1 };
    }

    if (sql.includes("UPDATE balancoestoque")) {
      const key = this.itemKey(Number(params[0]), Number(params[1]));
      transaction.quantities.set(key, Number(params[3]));
      this.updateCount += 1;
      return { rows: [], rowCount: 1 };
    }

    if (sql.includes("INSERT INTO balancoestoque")) {
      const key = this.itemKey(Number(params[1]), Number(params[2]));
      if (transaction.quantities.has(key) || this.quantities.has(key)) {
        throw new Error("duplicate_balance_item");
      }
      transaction.quantities.set(key, Number(params[3]));
      this.insertCount += 1;
      return { rows: [], rowCount: 1 };
    }

    throw new Error(`unexpected_query:${sql}`);
  }

  private itemKey(balanceId: number, productId: number): string {
    return `${balanceId}:${productId}`;
  }
}

function input(productId: number, signedQuantity = 1) {
  return {
    storeId: 1,
    balanceId: 77,
    productId,
    signedQuantity,
    totalQuantity: Math.abs(signedQuantity),
    quantityInput: Math.abs(signedQuantity),
    packageCount: 1,
    codigoUsuarioVrMaster: 501,
  };
}

function createService(transactionLogService?: Partial<TransactionLogService>) {
  return new BalancoService(
    {} as never,
    {
      register: jest.fn().mockResolvedValue(undefined),
      ...transactionLogService,
    } as unknown as TransactionLogService,
  );
}

describe("BalancoService concorrente", () => {
  it.each([2, 20])(
    "preserva todos os incrementos de %i celulares no mesmo item",
    async (devices) => {
      const database = new BalanceDatabaseHarness();
      const service = createService();

      await Promise.all(
        Array.from({ length: devices }, () =>
          database.transaction((client) =>
            service.registerMobileEntry(input(191), client),
          ),
        ),
      );

      expect(database.quantities.get("77:191")).toBe(devices);
      expect(database.insertCount).toBe(1);
      expect(database.updateCount).toBe(devices - 1);
    },
  );

  it("protege a primeira insercao simultanea quando balancoestoque nao existe", async () => {
    const database = new BalanceDatabaseHarness();
    const service = createService();

    await Promise.all([
      database.transaction((client) =>
        service.registerMobileEntry(input(191, 2), client),
      ),
      database.transaction((client) =>
        service.registerMobileEntry(input(191, 3), client),
      ),
    ]);

    expect(database.quantities.get("77:191")).toBe(5);
    expect(database.insertCount).toBe(1);
    expect(database.updateCount).toBe(1);
  });

  it("permite eventos simultaneos de produtos diferentes sem lock global", async () => {
    const database = new BalanceDatabaseHarness();
    const service = createService();
    let active = 0;
    let maxActive = 0;
    let arrivals = 0;
    let releaseBoth = () => undefined;
    const bothArrived = new Promise<void>((resolve) => {
      releaseBoth = resolve;
    });
    database.afterAdvisoryLock = async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      arrivals += 1;
      if (arrivals === 2) releaseBoth();
      await bothArrived;
      active -= 1;
    };

    await Promise.all([
      database.transaction((client) =>
        service.registerMobileEntry(input(191), client),
      ),
      database.transaction((client) =>
        service.registerMobileEntry(input(192), client),
      ),
    ]);

    expect(maxActive).toBe(2);
    expect(database.quantities.get("77:191")).toBe(1);
    expect(database.quantities.get("77:192")).toBe(1);
  });

  it("finalizacao concorrente aguarda lancamento iniciado e bloqueia os posteriores", async () => {
    const database = new BalanceDatabaseHarness();
    let releaseEntry = () => undefined;
    let signalEntryStarted = () => undefined;
    const entryCanFinish = new Promise<void>((resolve) => {
      releaseEntry = resolve;
    });
    const entryStarted = new Promise<void>((resolve) => {
      signalEntryStarted = resolve;
    });
    const service = createService({
      register: jest.fn().mockImplementation(async () => {
        signalEntryStarted();
        await entryCanFinish;
      }),
    });

    const recording = database.transaction((client) =>
      service.registerMobileEntry(input(191), client),
    );
    await entryStarted;
    let finalized = false;
    const finalization = database.finalize(77).then(() => {
      finalized = true;
    });
    await Promise.resolve();
    expect(finalized).toBe(false);

    releaseEntry();
    await recording;
    await finalization;

    expect(database.quantities.get("77:191")).toBe(1);
    expect(database.headers.get(77)?.status).toBe(1);
    await expect(
      database.transaction((client) =>
        service.registerMobileEntry(input(191), client),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(database.quantities.get("77:191")).toBe(1);
  });
});
