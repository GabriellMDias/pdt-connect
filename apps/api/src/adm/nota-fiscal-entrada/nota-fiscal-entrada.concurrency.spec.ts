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
  packageQuantity: number;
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

  constructor(private readonly requiredAdvisoryAttempts = 2) {}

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
      if (this.advisoryAttempts === this.requiredAdvisoryAttempts) {
        this.releaseAdvisoryAttempts();
      }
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

      const collectedTotal = this.sumNumericValues(params[0]);
      const packageQuantity = Number(params[1]);
      const usesCollectedTotal = Boolean(params[6]);
      const unitPackaging = Boolean(params[7]);
      const accumulatedTotal =
        current.quantity * current.packageQuantity + collectedTotal;
      const forcesUnitPackage =
        usesCollectedTotal &&
        unitPackaging &&
        !Number.isInteger(accumulatedTotal / packageQuantity);
      const updated = {
        ...current,
        quantity: usesCollectedTotal
          ? forcesUnitPackage
            ? accumulatedTotal
            : Number(
              (
                accumulatedTotal / packageQuantity
              ).toFixed(3),
            )
          : current.quantity + collectedTotal,
        packageQuantity: forcesUnitPackage ? 1 : packageQuantity,
      };
      transaction.collectorWrites.set(
        this.collectorKey(updated.storeId, updated.productId, updated.password),
        updated,
      );
      this.updateCount += 1;
      return { rows: [{ id: collectorId }], rowCount: 1 };
    }

    if (sql.includes("INSERT INTO public.notaentradacoletor (")) {
      const collectedTotal = this.sumNumericValues(params[3]);
      const packageQuantity = Number(params[4]);
      const usesCollectedTotal = Boolean(params[8]);
      const unitPackaging = Boolean(params[9]);
      const forcesUnitPackage =
        usesCollectedTotal &&
        unitPackaging &&
        !Number.isInteger(collectedTotal / packageQuantity);
      const row: CollectorRow = {
        id: this.nextCollectorId,
        storeId: Number(params[0]),
        productId: Number(params[1]),
        supplierId: null,
        password: Number(params[2]),
        quantity: usesCollectedTotal
          ? forcesUnitPackage
            ? collectedTotal
            : Number((collectedTotal / packageQuantity).toFixed(3))
          : collectedTotal,
        packageQuantity: forcesUnitPackage ? 1 : packageQuantity,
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

  private sumNumericValues(value: unknown): number {
    if (!Array.isArray(value)) return Number(value);
    return value.reduce((total, item) => total + Number(item), 0);
  }
}

function input(
  total: number,
  packageQuantity = 10,
): RegisterNotaFiscalEntradaInput {
  return inputWithCollections([{ quantity: total, total, packageQuantity }]);
}

type TestCollection = {
  quantity: number;
  total: number;
  packageQuantity: number;
  packagingType?: string;
  boxWeight?: number;
};

function inputWithCollections(
  collections: TestCollection[],
): RegisterNotaFiscalEntradaInput {
  return {
    storeId: 3,
    codigoUsuarioVrMaster: 501,
    password: 7,
    palletQuantity: null,
    appVersion: "2.7.0",
    items: collections.map((collection) => ({
        productId: 20,
        quantity: collection.quantity,
        total: collection.total,
        packageQuantity: collection.packageQuantity,
        packagingType: collection.packagingType,
        boxWeight: collection.boxWeight ?? 0,
        temperature: null,
        validities: [],
      })),
  };
}

function expectAccumulatedTotal(
  database: IncomingInvoiceDatabaseHarness,
  expectedTotal: number,
  expectedPackageQuantity: number,
): void {
  const rows = [...database.collectors.values()];
  expect(rows).toHaveLength(1);
  const row = rows[0];
  const expectedQuantity = Number(
    (expectedTotal / expectedPackageQuantity).toFixed(3),
  );
  const representedTotal = Number(
    (row.quantity * row.packageQuantity).toFixed(3),
  );

  expect(row.quantity).toBe(expectedQuantity);
  expect(row.packageQuantity).toBe(expectedPackageQuantity);
  expect(Math.abs(representedTotal - expectedTotal)).toBeLessThanOrEqual(
    expectedPackageQuantity / 2_000 + 0.0000001,
  );
}

function expectExactlyRepresentedTotal(
  database: IncomingInvoiceDatabaseHarness,
  expectedTotal: number,
  expectedQuantity: number,
  expectedPackageQuantity: number,
): void {
  const rows = [...database.collectors.values()];
  expect(rows).toHaveLength(1);
  const row = rows[0];

  expect(row.quantity).toBe(expectedQuantity);
  expect(row.packageQuantity).toBe(expectedPackageQuantity);
  expect(Number((row.quantity * row.packageQuantity).toFixed(3))).toBe(
    expectedTotal,
  );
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
        quantity: 0.5,
      }),
    ]);
    expect(database.insertCount).toBe(1);
    expect(database.updateCount).toBe(1);
    expect(database.logs).toEqual([
      { storeId: 3, productId: 20, formId: 698 },
      { storeId: 3, productId: 20, formId: 698 },
    ]);
  });

  it("preserva o total existente ao trocar a embalagem no UPDATE", async () => {
    const database = new IncomingInvoiceDatabaseHarness(1);
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );
    const firstTransmission = inputWithCollections([
      { quantity: 5, total: 10, packageQuantity: 2 },
      { quantity: 2, total: 4, packageQuantity: 2 },
    ]);

    await database.transaction((client) =>
      service.registerConference(firstTransmission, client),
    );

    expectAccumulatedTotal(database, 14, 2);

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          { quantity: 1, total: 1, packageQuantity: 1 },
          { quantity: 1, total: 1, packageQuantity: 1 },
        ]),
        client,
      ),
    );

    expectAccumulatedTotal(database, 16, 1);
    expect(database.insertCount).toBe(1);
    expect(database.updateCount).toBe(1);
  });

  it("acumula corretamente na transição de embalagem 2 para 2", async () => {
    const database = new IncomingInvoiceDatabaseHarness(1);
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          { quantity: 5, total: 10, packageQuantity: 2 },
          { quantity: 2, total: 4, packageQuantity: 2 },
        ]),
        client,
      ),
    );
    expectAccumulatedTotal(database, 14, 2);

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          { quantity: 3, total: 6, packageQuantity: 2 },
          { quantity: 1, total: 2, packageQuantity: 2 },
        ]),
        client,
      ),
    );
    expectAccumulatedTotal(database, 22, 2);
  });

  it("acumula corretamente na transição de embalagem 1 para 2", async () => {
    const database = new IncomingInvoiceDatabaseHarness(1);
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          { quantity: 5, total: 5, packageQuantity: 1 },
          { quantity: 3, total: 3, packageQuantity: 1 },
        ]),
        client,
      ),
    );
    expectAccumulatedTotal(database, 8, 1);

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          { quantity: 2, total: 4, packageQuantity: 2 },
          { quantity: 3, total: 6, packageQuantity: 2 },
        ]),
        client,
      ),
    );
    expectAccumulatedTotal(database, 18, 2);
  });

  it("acumula três transmissões com várias coletas e precisão numeric(12,3)", async () => {
    const database = new IncomingInvoiceDatabaseHarness(1);
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );
    const transmissions: Array<{
      collections: TestCollection[];
      accumulatedTotal: number;
      finalPackageQuantity: number;
    }> = [
      {
        collections: [
          { quantity: 5, total: 10, packageQuantity: 2 },
          { quantity: 2, total: 4, packageQuantity: 2 },
        ],
        accumulatedTotal: 14,
        finalPackageQuantity: 2,
      },
      {
        collections: [
          { quantity: 1, total: 1, packageQuantity: 1 },
          { quantity: 1, total: 1, packageQuantity: 1 },
        ],
        accumulatedTotal: 16,
        finalPackageQuantity: 1,
      },
      {
        collections: [
          { quantity: 1, total: 3, packageQuantity: 3 },
          { quantity: 2, total: 6, packageQuantity: 3 },
        ],
        accumulatedTotal: 25,
        finalPackageQuantity: 3,
      },
    ];

    for (const transmission of transmissions) {
      await database.transaction((client) =>
        service.registerConference(
          inputWithCollections(transmission.collections),
          client,
        ),
      );
      expectAccumulatedTotal(
        database,
        transmission.accumulatedTotal,
        transmission.finalPackageQuantity,
      );
    }
  });

  it("acumula entre transmissões usando apenas o Total líquido de KG", async () => {
    const database = new IncomingInvoiceDatabaseHarness(1);
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          {
            quantity: 1,
            total: 9,
            packageQuantity: 10,
            packagingType: "KG",
            boxWeight: 1,
          },
          {
            quantity: 1,
            total: 4.5,
            packageQuantity: 5,
            packagingType: "KG",
            boxWeight: 0.5,
          },
        ]),
        client,
      ),
    );
    expectAccumulatedTotal(database, 13.5, 5);

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          {
            quantity: 1,
            total: 2.5,
            packageQuantity: 3,
            packagingType: "KG",
            boxWeight: 0.5,
          },
          {
            quantity: 1,
            total: 1.5,
            packageQuantity: 2,
            packagingType: "KG",
            boxWeight: 0.5,
          },
        ]),
        client,
      ),
    );
    expectAccumulatedTotal(database, 17.5, 2);
  });

  it("força embalagem 1 para UNIDADE quando o acumulado seria fracionado", async () => {
    const database = new IncomingInvoiceDatabaseHarness(1);
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          {
            quantity: 5,
            total: 10,
            packageQuantity: 2,
            packagingType: "UNIDADE",
          },
          {
            quantity: 2,
            total: 4,
            packageQuantity: 2,
            packagingType: "UNIDADE",
          },
        ]),
        client,
      ),
    );
    expectAccumulatedTotal(database, 14, 2);

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          {
            quantity: 0.25,
            total: 1,
            packageQuantity: 4,
            packagingType: "UNIDADE",
          },
        ]),
        client,
      ),
    );
    expectAccumulatedTotal(database, 15, 1);

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          {
            quantity: 1,
            total: 3,
            packageQuantity: 3,
            packagingType: "UNIDADE",
          },
        ]),
        client,
      ),
    );
    expectAccumulatedTotal(database, 18, 3);
    expect(database.insertCount).toBe(1);
    expect(database.updateCount).toBe(2);
  });

  it("força embalagem 1 no INSERT com várias coletas de UNIDADE", async () => {
    const database = new IncomingInvoiceDatabaseHarness(1);
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          {
            quantity: 1,
            total: 5,
            packageQuantity: 5,
            packagingType: "UNIDADE",
          },
          {
            quantity: 5,
            total: 10,
            packageQuantity: 2,
            packagingType: "UNIDADE",
          },
        ]),
        client,
      ),
    );

    expectAccumulatedTotal(database, 15, 1);
    expect(database.insertCount).toBe(1);
    expect(database.updateCount).toBe(0);
  });

  it.each([
    {
      title: "mantém 7 x 2 quando o total 14 é divisível",
      total: 14,
      expectedQuantity: 7,
      expectedPackageQuantity: 2,
    },
    {
      title: "força 15 x 1 quando o total 15 não é divisível por 2",
      total: 15,
      expectedQuantity: 15,
      expectedPackageQuantity: 1,
    },
  ])("UNIDADE no INSERT: $title", async (testCase) => {
    const database = new IncomingInvoiceDatabaseHarness(1);
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          {
            quantity: testCase.total / 2,
            total: testCase.total,
            packageQuantity: 2,
            packagingType: "UNIDADE",
          },
        ]),
        client,
      ),
    );

    expectExactlyRepresentedTotal(
      database,
      testCase.total,
      testCase.expectedQuantity,
      testCase.expectedPackageQuantity,
    );
  });

  it.each([
    {
      title: "força 17 x 1 ao acrescentar 3 ao total existente 14",
      newTotal: 3,
      expectedQuantity: 17,
      expectedPackageQuantity: 1,
    },
    {
      title: "mantém 8 x 2 ao acrescentar 2 ao total existente 14",
      newTotal: 2,
      expectedQuantity: 8,
      expectedPackageQuantity: 2,
    },
  ])("UNIDADE no UPDATE: $title", async (testCase) => {
    const database = new IncomingInvoiceDatabaseHarness(1);
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          {
            quantity: 7,
            total: 14,
            packageQuantity: 2,
            packagingType: "UNIDADE",
          },
        ]),
        client,
      ),
    );
    expectExactlyRepresentedTotal(database, 14, 7, 2);

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          {
            quantity: testCase.newTotal / 2,
            total: testCase.newTotal,
            packageQuantity: 2,
            packagingType: "UNIDADE",
          },
        ]),
        client,
      ),
    );

    expectExactlyRepresentedTotal(
      database,
      14 + testCase.newTotal,
      testCase.expectedQuantity,
      testCase.expectedPackageQuantity,
    );
  });

  it("KG mantém quantidade fracionada quando total 15 usa embalagem 2", async () => {
    const database = new IncomingInvoiceDatabaseHarness(1);
    const service = new NotaFiscalEntradaService(
      {} as never,
      new TransactionLogService(),
    );

    await database.transaction((client) =>
      service.registerConference(
        inputWithCollections([
          {
            quantity: 7.5,
            total: 15,
            packageQuantity: 2,
            packagingType: "KG",
          },
        ]),
        client,
      ),
    );

    expectExactlyRepresentedTotal(database, 15, 7.5, 2);
  });
});
