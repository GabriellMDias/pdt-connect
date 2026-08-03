import type { PoolClient } from "pg";
import { MobileSyncProcessorRegistry } from "./mobile-sync.processor.registry";
import { MobileSyncReceiptsRepository } from "./mobile-sync.receipts.repository";
import { MobileSyncService } from "./mobile-sync.service";
import type { MobileSyncReceiptRow } from "./mobile-sync.types";

type TransactionState = {
  client: PoolClient;
  staged: Map<string, MobileSyncReceiptRow>;
  reservations: Set<string>;
  releases: Array<() => void>;
};

type Reservation = {
  owner: TransactionState;
  completed: Promise<void>;
  release: () => void;
};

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

class TransactionalReceiptHarness {
  readonly committed = new Map<string, MobileSyncReceiptRow>();
  private readonly transactionByClient = new WeakMap<object, TransactionState>();
  private readonly reservations = new Map<string, Reservation>();
  private readonly rowLocks = new Map<string, AsyncMutex>();
  private initialRaceEventId: string | null = null;
  private initialRaceArrivals = 0;
  private initialRaceGate: Promise<void> = Promise.resolve();
  private releaseInitialRace = () => undefined;

  readonly pg = {
    transaction: async <T>(callback: (client: PoolClient) => Promise<T>): Promise<T> => {
      const client = {
        query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
      } as unknown as PoolClient;
      const transaction: TransactionState = {
        client,
        staged: new Map(),
        reservations: new Set(),
        releases: [],
      };
      this.transactionByClient.set(client as object, transaction);

      try {
        const result = await callback(client);
        for (const [eventId, receipt] of transaction.staged) {
          this.committed.set(eventId, { ...receipt });
        }
        return result;
      } finally {
        for (const eventId of transaction.reservations) {
          const reservation = this.reservations.get(eventId);
          if (reservation?.owner === transaction) {
            this.reservations.delete(eventId);
            reservation.release();
          }
        }
        for (const release of transaction.releases.reverse()) release();
        this.transactionByClient.delete(client as object);
      }
    },
  };

  readonly receipts = {
    findByEventId: async (eventId: string, client: PoolClient) => {
      const transaction = this.getTransaction(client);
      if (!this.committed.has(eventId)) {
        await this.waitForInitialRace(eventId);
        return null;
      }

      const mutex = this.rowLocks.get(eventId) ?? new AsyncMutex();
      this.rowLocks.set(eventId, mutex);
      transaction.releases.push(await mutex.acquire());
      const current = this.committed.get(eventId);
      return current ? { ...current } : null;
    },

    insertProcessingReceipt: async (input: any, client: PoolClient) => {
      const transaction = this.getTransaction(client);
      while (true) {
        if (this.committed.has(input.eventId)) throw this.uniqueViolation();
        const existingReservation = this.reservations.get(input.eventId);
        if (!existingReservation) break;
        await existingReservation.completed;
      }

      let release = () => undefined;
      const completed = new Promise<void>((resolve) => {
        release = resolve;
      });
      this.reservations.set(input.eventId, {
        owner: transaction,
        completed,
        release,
      });
      transaction.reservations.add(input.eventId);
      transaction.staged.set(input.eventId, {
        receipt_id: input.receiptId,
        event_id: input.eventId,
        event_type: input.eventType,
        aggregate_type: input.aggregateType,
        aggregate_key: input.aggregateKey,
        store_id: input.storeId,
        user_id: input.userId,
        device_id: input.deviceId,
        schema_version: input.schemaVersion,
        payload_hash: input.payloadHash,
        request_payload_json: JSON.parse(input.requestPayloadJson),
        response_payload_json: null,
        status: "processing",
        error_code: null,
        error_message: null,
        processed_at: null,
        created_at: input.createdAt,
        updated_at: input.createdAt,
      });
    },

    markProcessingForRetry: async (
      receiptId: string,
      updatedAt: string,
      client: PoolClient,
    ) => {
      const { eventId, receipt, transaction } = this.findByReceiptId(
        receiptId,
        client,
      );
      transaction.staged.set(eventId, {
        ...receipt,
        status: "processing",
        error_code: null,
        error_message: null,
        updated_at: updatedAt,
      });
    },

    markProcessed: async (
      receiptId: string,
      responsePayloadJson: string,
      processedAt: string,
      client: PoolClient,
    ) => {
      const { eventId, receipt, transaction } = this.findByReceiptId(
        receiptId,
        client,
      );
      transaction.staged.set(eventId, {
        ...receipt,
        response_payload_json: JSON.parse(responsePayloadJson),
        status: "processed",
        error_code: null,
        error_message: null,
        processed_at: processedAt,
        updated_at: processedAt,
      });
    },

    markFailed: async (
      receiptId: string,
      status: "temporary_error" | "permanent_error",
      errorCode: string,
      errorMessage: string,
      updatedAt: string,
      client: PoolClient,
    ) => {
      const { eventId, receipt, transaction } = this.findByReceiptId(
        receiptId,
        client,
      );
      transaction.staged.set(eventId, {
        ...receipt,
        status,
        error_code: errorCode,
        error_message: errorMessage,
        updated_at: updatedAt,
      });
    },
  };

  synchronizeInitialFinds(eventId: string): void {
    this.initialRaceEventId = eventId;
    this.initialRaceArrivals = 0;
    this.initialRaceGate = new Promise<void>((resolve) => {
      this.releaseInitialRace = resolve;
    });
  }

  private async waitForInitialRace(eventId: string): Promise<void> {
    if (this.initialRaceEventId !== eventId) return;
    this.initialRaceArrivals += 1;
    if (this.initialRaceArrivals === 2) this.releaseInitialRace();
    await this.initialRaceGate;
    if (this.initialRaceArrivals >= 2) this.initialRaceEventId = null;
  }

  private getTransaction(client: PoolClient): TransactionState {
    const transaction = this.transactionByClient.get(client as object);
    if (!transaction) throw new Error("transaction_not_found");
    return transaction;
  }

  private findByReceiptId(receiptId: string, client: PoolClient) {
    const transaction = this.getTransaction(client);
    for (const [eventId, receipt] of transaction.staged) {
      if (receipt.receipt_id === receiptId) {
        return { eventId, receipt, transaction };
      }
    }
    for (const [eventId, receipt] of this.committed) {
      if (receipt.receipt_id === receiptId) {
        return { eventId, receipt, transaction };
      }
    }
    throw new Error("receipt_not_found");
  }

  private uniqueViolation(): Error {
    return Object.assign(new Error("duplicate event_id"), {
      code: "23505",
      constraint: "uq_mobile_event_receipts_event_id",
    });
  }
}

const user = {
  id: 10,
  email: "user@test.com",
  permissions: [],
  codigoUsuarioVrMaster: 501,
};

function event(eventId: string) {
  return {
    eventId,
    eventType: "mobile.noop",
    schemaVersion: 1,
    payload: { quantity: 3 },
  };
}

function createService(harness: TransactionalReceiptHarness, process: jest.Mock) {
  return new MobileSyncService(
    harness.pg as never,
    harness.receipts as unknown as MobileSyncReceiptsRepository,
    { resolve: () => ({ canHandle: () => true, process }) } as unknown as MobileSyncProcessorRegistry,
  );
}

describe("MobileSyncService concorrente", () => {
  it("duas requisicoes simultaneas do mesmo eventId executam um unico efeito", async () => {
    const eventId = "6d35fc53-c87e-4766-b3f6-70d43f112f8c";
    const harness = new TransactionalReceiptHarness();
    harness.synchronizeInitialFinds(eventId);
    const effects = new Set<string>();
    const process = jest.fn().mockImplementation(async ({ event: current }) => {
      effects.add(current.eventId);
      return { accepted: true };
    });
    const service = createService(harness, process);

    const responses = await Promise.all([
      service.pushEvents(user, { events: [event(eventId)] }),
      service.pushEvents(user, { events: [event(eventId)] }),
    ]);

    expect(responses.map((response) => response.acknowledgements[0].status).sort()).toEqual([
      "duplicate",
      "processed",
    ]);
    expect(process).toHaveBeenCalledTimes(1);
    expect(effects.size).toBe(1);
    expect(harness.committed.get(eventId)?.status).toBe("processed");
  });

  it("dois eventIds com payload identico executam dois efeitos legitimos", async () => {
    const firstId = "6d35fc53-c87e-4766-b3f6-70d43f112f8c";
    const secondId = "59f4bd52-b9ef-4557-a315-bb1c8e357282";
    const harness = new TransactionalReceiptHarness();
    const effects = new Set<string>();
    const process = jest.fn().mockImplementation(async ({ event: current }) => {
      effects.add(current.eventId);
      return { accepted: true };
    });
    const service = createService(harness, process);

    const responses = await Promise.all([
      service.pushEvents(user, { events: [event(firstId)] }),
      service.pushEvents(user, { events: [event(secondId)] }),
    ]);

    expect(responses.map((response) => response.acknowledgements[0].status)).toEqual([
      "processed",
      "processed",
    ]);
    expect(process).toHaveBeenCalledTimes(2);
    expect(effects).toEqual(new Set([firstId, secondId]));
    expect(harness.committed.size).toBe(2);
  });

  it("resposta perdida depois do commit converge para duplicate no retry", async () => {
    const eventId = "6d35fc53-c87e-4766-b3f6-70d43f112f8c";
    const harness = new TransactionalReceiptHarness();
    const process = jest.fn().mockResolvedValue({ accepted: true });
    const service = createService(harness, process);

    await service.pushEvents(user, { events: [event(eventId)] });
    const retry = await service.pushEvents(user, { events: [event(eventId)] });

    expect(retry.acknowledgements[0]).toMatchObject({
      eventId,
      status: "duplicate",
    });
    expect(retry.acknowledgements[0].receiptId).toBeTruthy();
    expect(retry.acknowledgements[0].processedAt).toBeTruthy();
    expect(process).toHaveBeenCalledTimes(1);
  });
});
