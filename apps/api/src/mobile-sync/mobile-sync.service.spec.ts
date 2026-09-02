import { ForbiddenException } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { PgService } from "../db/pg/pg.service";
import { MobileSyncPermanentError } from "./mobile-sync.errors";
import { MobileSyncProcessorRegistry } from "./mobile-sync.processor.registry";
import { MobileSyncReceiptsRepository } from "./mobile-sync.receipts.repository";
import { MobileSyncService } from "./mobile-sync.service";

describe("MobileSyncService", () => {
  let service: MobileSyncService;
  let clientQueryMock: jest.Mock;

  const pgMock = {
    transaction: jest.fn(),
  };

  const receiptsRepositoryMock = {
    findByEventId: jest.fn(),
    insertProcessingReceipt: jest.fn(),
    markProcessingForRetry: jest.fn(),
    markProcessed: jest.fn(),
    markFailed: jest.fn(),
  };

  const processorRegistryMock = {
    resolve: jest.fn(),
  };

  const user = {
    id: 10,
    email: "user@test.com",
    permissions: [],
    codigoUsuarioVrMaster: 501,
  };

  const event = {
    eventId: "6d35fc53-c87e-4766-b3f6-70d43f112f8c",
    eventType: "mobile.noop",
    schemaVersion: 1,
    payload: { ok: true },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    clientQueryMock = jest.fn().mockResolvedValue({ rows: [] });
    pgMock.transaction.mockImplementation(async (callback: any) =>
      callback({ query: clientQueryMock }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MobileSyncService,
        { provide: PgService, useValue: pgMock },
        {
          provide: MobileSyncReceiptsRepository,
          useValue: receiptsRepositoryMock,
        },
        {
          provide: MobileSyncProcessorRegistry,
          useValue: processorRegistryMock,
        },
      ],
    }).compile();

    service = module.get<MobileSyncService>(MobileSyncService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("deve processar normalmente no primeiro envio", async () => {
    receiptsRepositoryMock.findByEventId.mockResolvedValue(null);
    receiptsRepositoryMock.insertProcessingReceipt.mockResolvedValue(undefined);
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process: jest.fn().mockResolvedValue({ accepted: true }),
    });

    const response = await service.pushEvents(user, { events: [event] });

    expect(
      receiptsRepositoryMock.insertProcessingReceipt,
    ).toHaveBeenCalledTimes(1);
    expect(receiptsRepositoryMock.markProcessed).toHaveBeenCalledTimes(1);
    expect(clientQueryMock.mock.calls.map(([sql]) => sql)).toEqual([
      "SAVEPOINT mobile_sync_business_effect",
      "RELEASE SAVEPOINT mobile_sync_business_effect",
    ]);
    expect(response.acknowledgements[0].status).toBe("processed");
    expect(response.summary.processed).toBe(1);
  });

  it("deve retornar duplicate quando o mesmo event_id for reenviado", async () => {
    jest
      .spyOn(service as any, "computePayloadHash")
      .mockReturnValue("fixed-hash");
    receiptsRepositoryMock.findByEventId.mockResolvedValue({
      receipt_id: "receipt-1",
      event_id: event.eventId,
      event_type: event.eventType,
      aggregate_type: null,
      aggregate_key: null,
      store_id: null,
      user_id: user.id,
      device_id: null,
      schema_version: 1,
      payload_hash: "fixed-hash",
      request_payload_json: event,
      response_payload_json: { accepted: true },
      status: "processed",
      error_code: null,
      error_message: null,
      processed_at: "2026-03-18T12:00:00.000Z",
      created_at: "2026-03-18T12:00:00.000Z",
      updated_at: "2026-03-18T12:00:00.000Z",
    });

    const response = await service.pushEvents(user, { events: [event] });

    expect(
      receiptsRepositoryMock.insertProcessingReceipt,
    ).not.toHaveBeenCalled();
    expect(receiptsRepositoryMock.markProcessed).not.toHaveBeenCalled();
    expect(response.acknowledgements[0].status).toBe("duplicate");
    expect(response.summary.duplicates).toBe(1);
  });

  it("não executa novamente a NF de saída quando o eventId já foi processado", async () => {
    const addQuantity = jest.fn().mockResolvedValue(undefined);
    const registerTransactionLog = jest.fn().mockResolvedValue(undefined);
    const process = jest.fn().mockImplementation(async (context) => {
      const items = context.event.payload.items as Array<{ total: number }>;
      await addQuantity(
        items.reduce((total, item) => total + item.total, 0),
      );
      await registerTransactionLog();
      return { accepted: true };
    });
    const outgoingInvoiceEvent = {
      ...event,
      eventType: "outgoing_invoice.conference.submitted",
      storeId: 1,
      schemaVersion: 3,
      payload: {
        senha: "000123",
        appVersion: "2.7.0",
        items: [
          { id_produto: 191, quantidade: 2, total: 4, qtdembalagem: 2 },
          { id_produto: 191, quantidade: 5, total: 10, qtdembalagem: 2 },
        ],
      },
    };
    jest.spyOn(service as any, "computePayloadHash").mockReturnValue("nf-hash");
    receiptsRepositoryMock.findByEventId
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        receipt_id: "receipt-nf",
        event_id: outgoingInvoiceEvent.eventId,
        event_type: outgoingInvoiceEvent.eventType,
        aggregate_type: null,
        aggregate_key: null,
        store_id: 1,
        user_id: user.id,
        device_id: null,
        schema_version: 3,
        payload_hash: "nf-hash",
        request_payload_json: outgoingInvoiceEvent,
        response_payload_json: { accepted: true },
        status: "processed",
        error_code: null,
        error_message: null,
        processed_at: "2026-08-04T12:00:00.000Z",
        created_at: "2026-08-04T12:00:00.000Z",
        updated_at: "2026-08-04T12:00:00.000Z",
      });
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process,
    });

    const first = await service.pushEvents(user, {
      events: [outgoingInvoiceEvent],
    });
    const retry = await service.pushEvents(user, {
      events: [outgoingInvoiceEvent],
    });

    expect(first.acknowledgements[0].status).toBe("processed");
    expect(retry.acknowledgements[0].status).toBe("duplicate");
    expect(process).toHaveBeenCalledTimes(1);
    expect(addQuantity).toHaveBeenCalledTimes(1);
    expect(addQuantity).toHaveBeenCalledWith(14);
    expect(registerTransactionLog).toHaveBeenCalledTimes(1);
  });

  it("mantém 16 x 1 ao retransmitir a segunda NF Entrada", async () => {
    const addQuantity = jest.fn().mockResolvedValue(undefined);
    const insertValidity = jest.fn().mockResolvedValue(undefined);
    const registerTransactionLog = jest.fn().mockResolvedValue(undefined);
    const collector = { quantity: 0, packageQuantity: 0 };
    const collectorSnapshots: Array<{
      quantity: number;
      packageQuantity: number;
      representedTotal: number;
    }> = [];
    const process = jest.fn().mockImplementation(async (context) => {
      const items = context.event.payload.items as Array<{
        id_produto: number;
        total: number;
        qtdembalagem: number;
        validades: unknown[];
      }>;
      const groupedTotals = new Map<number, number>();
      for (const item of items) {
        groupedTotals.set(
          item.id_produto,
          (groupedTotals.get(item.id_produto) ?? 0) + item.total,
        );
        for (const validity of item.validades) {
          await insertValidity(validity);
        }
      }
      for (const [productId, total] of groupedTotals) {
        const packageQuantity =
          items[items.length - 1]?.qtdembalagem ?? 0;
        const existingTotal =
          collector.quantity * collector.packageQuantity;
        collector.quantity = (existingTotal + total) / packageQuantity;
        collector.packageQuantity = packageQuantity;
        collectorSnapshots.push({
          quantity: collector.quantity,
          packageQuantity: collector.packageQuantity,
          representedTotal:
            collector.quantity * collector.packageQuantity,
        });
        await addQuantity(total);
        await registerTransactionLog(productId);
      }
      return {
        accepted: true,
        validityCount: items.reduce(
          (total, item) => total + item.validades.length,
          0,
        ),
      };
    });
    const incomingInvoiceEvent = {
      ...event,
      eventType: "incoming_invoice.conference.submitted",
      storeId: 1,
      schemaVersion: 3,
      payload: {
        senha: "000123",
        quantidadePaletes: null,
        appVersion: "2.7.0",
        items: [
          {
            id_produto: 191,
            quantidade: 2,
            total: 4,
            qtdembalagem: 2,
            pesoCaixa: 0,
            temperatura: null,
            validades: [{ dataValidade: "2027-12-31", quantidade: 4 }],
          },
          {
            id_produto: 191,
            quantidade: 5,
            total: 10,
            qtdembalagem: 2,
            pesoCaixa: 0,
            temperatura: null,
            validades: [{ dataValidade: "2028-01-31", quantidade: 10 }],
          },
        ],
      },
    };
    const secondIncomingInvoiceEvent = {
      ...incomingInvoiceEvent,
      eventId: "34c09238-1679-4b63-bfea-877e22a27b87",
      payload: {
        ...incomingInvoiceEvent.payload,
        items: [
          {
            id_produto: 191,
            quantidade: 2,
            total: 2,
            qtdembalagem: 1,
            pesoCaixa: 0,
            temperatura: null,
            validades: [],
          },
        ],
      },
    };
    jest
      .spyOn(service as any, "computePayloadHash")
      .mockReturnValue("incoming-nf-hash");
    receiptsRepositoryMock.findByEventId
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        receipt_id: "receipt-incoming-nf",
        event_id: secondIncomingInvoiceEvent.eventId,
        event_type: secondIncomingInvoiceEvent.eventType,
        aggregate_type: null,
        aggregate_key: null,
        store_id: 1,
        user_id: user.id,
        device_id: null,
        schema_version: 3,
        payload_hash: "incoming-nf-hash",
        request_payload_json: secondIncomingInvoiceEvent,
        response_payload_json: { accepted: true, validityCount: 0 },
        status: "processed",
        error_code: null,
        error_message: null,
        processed_at: "2026-08-07T12:00:00.000Z",
        created_at: "2026-08-07T12:00:00.000Z",
        updated_at: "2026-08-07T12:00:00.000Z",
      });
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process,
    });

    const first = await service.pushEvents(user, {
      events: [incomingInvoiceEvent],
    });
    const second = await service.pushEvents(user, {
      events: [secondIncomingInvoiceEvent],
    });
    const retry = await service.pushEvents(user, {
      events: [secondIncomingInvoiceEvent],
    });

    expect(first.acknowledgements[0].status).toBe("processed");
    expect(second.acknowledgements[0].status).toBe("processed");
    expect(retry.acknowledgements[0].status).toBe("duplicate");
    expect(process).toHaveBeenCalledTimes(2);
    expect(addQuantity).toHaveBeenCalledTimes(2);
    expect(addQuantity).toHaveBeenNthCalledWith(1, 14);
    expect(addQuantity).toHaveBeenNthCalledWith(2, 2);
    expect(insertValidity).toHaveBeenCalledTimes(2);
    expect(registerTransactionLog).toHaveBeenCalledTimes(2);
    expect(collectorSnapshots).toEqual([
      { quantity: 7, packageQuantity: 2, representedTotal: 14 },
      { quantity: 16, packageQuantity: 1, representedTotal: 16 },
    ]);
    expect(collector).toEqual({ quantity: 16, packageQuantity: 1 });
  });

  it("deve rejeitar o mesmo event_id quando o payload for diferente", async () => {
    jest
      .spyOn(service as any, "computePayloadHash")
      .mockReturnValue("new-payload-hash");
    receiptsRepositoryMock.findByEventId.mockResolvedValue({
      receipt_id: "receipt-1",
      event_id: event.eventId,
      event_type: event.eventType,
      aggregate_type: null,
      aggregate_key: null,
      store_id: null,
      user_id: user.id,
      device_id: null,
      schema_version: 1,
      payload_hash: "original-payload-hash",
      request_payload_json: event,
      response_payload_json: { accepted: true },
      status: "processed",
      error_code: null,
      error_message: null,
      processed_at: "2026-03-18T12:00:00.000Z",
      created_at: "2026-03-18T12:00:00.000Z",
      updated_at: "2026-03-18T12:00:00.000Z",
    });

    const response = await service.pushEvents(user, { events: [event] });

    expect(response.acknowledgements[0]).toMatchObject({
      status: "permanent_error",
      errorCode: "event_id_payload_mismatch",
      retryable: false,
    });
    expect(receiptsRepositoryMock.markProcessed).not.toHaveBeenCalled();
  });

  it("processa dois eventIds diferentes mesmo quando o payload e identico", async () => {
    receiptsRepositoryMock.findByEventId.mockResolvedValue(null);
    receiptsRepositoryMock.insertProcessingReceipt.mockResolvedValue(undefined);
    const process = jest.fn().mockResolvedValue({ accepted: true });
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process,
    });
    const secondEvent = {
      ...event,
      eventId: "59f4bd52-b9ef-4557-a315-bb1c8e357282",
    };

    const response = await service.pushEvents(user, {
      events: [event, secondEvent],
    });

    expect(
      response.acknowledgements.map((ack) => [ack.eventId, ack.status]),
    ).toEqual([
      [event.eventId, "processed"],
      [secondEvent.eventId, "processed"],
    ]);
    expect(process).toHaveBeenCalledTimes(2);
    expect(
      receiptsRepositoryMock.insertProcessingReceipt,
    ).toHaveBeenCalledTimes(2);
  });

  it("deve tratar erro de regra de negocio como permanente", async () => {
    receiptsRepositoryMock.findByEventId.mockResolvedValue(null);
    receiptsRepositoryMock.insertProcessingReceipt.mockResolvedValue(undefined);
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process: jest
        .fn()
        .mockRejectedValue(
          new MobileSyncPermanentError(
            "business_rule_failed",
            "Evento rejeitado pela regra.",
          ),
        ),
    });

    const response = await service.pushEvents(user, { events: [event] });

    expect(receiptsRepositoryMock.markFailed).toHaveBeenCalledWith(
      expect.any(String),
      "permanent_error",
      "business_rule_failed",
      "Evento rejeitado pela regra.",
      expect.any(String),
      expect.anything(),
    );
    expect(response.acknowledgements[0].status).toBe("permanent_error");
    expect(response.acknowledgements[0].retryable).toBe(false);
    expect(clientQueryMock.mock.calls.map(([sql]) => sql)).toEqual([
      "SAVEPOINT mobile_sync_business_effect",
      "ROLLBACK TO SAVEPOINT mobile_sync_business_effect",
      "RELEASE SAVEPOINT mobile_sync_business_effect",
    ]);
  });

  it("reverte escrita parcial antes de persistir o erro do receipt", async () => {
    receiptsRepositoryMock.findByEventId.mockResolvedValue(null);
    receiptsRepositoryMock.insertProcessingReceipt.mockResolvedValue(undefined);
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process: jest.fn().mockImplementation(async (context) => {
        await context.client.query("INSERT INTO business_effect VALUES (1)");
        throw new MobileSyncPermanentError(
          "partial_effect_failed",
          "Falha depois da escrita parcial.",
        );
      }),
    });

    const response = await service.pushEvents(user, { events: [event] });

    expect(clientQueryMock.mock.calls.map(([sql]) => sql)).toEqual([
      "SAVEPOINT mobile_sync_business_effect",
      "INSERT INTO business_effect VALUES (1)",
      "ROLLBACK TO SAVEPOINT mobile_sync_business_effect",
      "RELEASE SAVEPOINT mobile_sync_business_effect",
    ]);
    expect(receiptsRepositoryMock.markFailed).toHaveBeenCalledTimes(1);
    expect(response.acknowledgements[0]).toMatchObject({
      eventId: event.eventId,
      status: "permanent_error",
    });
  });

  it("nao confirma o efeito quando falha ao marcar o receipt como processed", async () => {
    receiptsRepositoryMock.findByEventId.mockResolvedValue(null);
    receiptsRepositoryMock.insertProcessingReceipt.mockResolvedValue(undefined);
    receiptsRepositoryMock.markProcessed.mockRejectedValueOnce(
      new Error("receipt_update_failed"),
    );
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process: jest.fn().mockImplementation(async (context) => {
        await context.client.query("INSERT INTO business_effect VALUES (1)");
        return { accepted: true };
      }),
    });

    const response = await service.pushEvents(user, { events: [event] });

    expect(clientQueryMock.mock.calls.map(([sql]) => sql)).toEqual([
      "SAVEPOINT mobile_sync_business_effect",
      "INSERT INTO business_effect VALUES (1)",
      "ROLLBACK TO SAVEPOINT mobile_sync_business_effect",
      "RELEASE SAVEPOINT mobile_sync_business_effect",
    ]);
    expect(response.acknowledgements[0]).toMatchObject({
      eventId: event.eventId,
      status: "temporary_error",
      errorCode: "temporary_processing_error",
    });
  });

  it("deve recuperar receipt antigo que ficou em processing", async () => {
    jest
      .spyOn(service as any, "computePayloadHash")
      .mockReturnValue("fixed-hash");
    receiptsRepositoryMock.findByEventId.mockResolvedValue({
      receipt_id: "receipt-1",
      event_id: event.eventId,
      event_type: event.eventType,
      aggregate_type: null,
      aggregate_key: null,
      store_id: null,
      user_id: user.id,
      device_id: null,
      schema_version: 1,
      payload_hash: "fixed-hash",
      request_payload_json: event,
      response_payload_json: null,
      status: "processing",
      error_code: null,
      error_message: null,
      processed_at: null,
      created_at: "2026-03-18T12:00:00.000Z",
      updated_at: "2026-03-18T12:00:00.000Z",
    });
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process: jest.fn().mockResolvedValue({ accepted: true }),
    });

    const response = await service.pushEvents(user, { events: [event] });

    expect(receiptsRepositoryMock.markProcessingForRetry).toHaveBeenCalledWith(
      "receipt-1",
      expect.any(String),
      expect.anything(),
    );
    expect(response.acknowledgements[0].status).toBe("processed");
    expect(
      receiptsRepositoryMock.insertProcessingReceipt,
    ).not.toHaveBeenCalled();
  });

  it("usa updated_at como metadado seguro para duplicate legado sem processed_at", async () => {
    jest
      .spyOn(service as any, "computePayloadHash")
      .mockReturnValue("fixed-hash");
    receiptsRepositoryMock.findByEventId.mockResolvedValue({
      receipt_id: "receipt-legacy",
      event_id: event.eventId,
      event_type: event.eventType,
      aggregate_type: null,
      aggregate_key: null,
      store_id: null,
      user_id: user.id,
      device_id: null,
      schema_version: 1,
      payload_hash: "fixed-hash",
      request_payload_json: event,
      response_payload_json: { accepted: true },
      status: "processed",
      error_code: null,
      error_message: null,
      processed_at: null,
      created_at: "2026-03-18T12:00:00.000Z",
      updated_at: "2026-03-18T12:00:01.000Z",
    });

    const response = await service.pushEvents(user, { events: [event] });

    expect(response.acknowledgements[0]).toMatchObject({
      status: "duplicate",
      receiptId: "receipt-legacy",
      processedAt: "2026-03-18T12:00:01.000Z",
    });
  });

  it("processa uma vez quando duas requisicoes simultaneas enviam o mesmo eventId", async () => {
    let receipt: Record<string, unknown> | null = null;
    let transactionTail = Promise.resolve();
    let businessEffects = 0;
    pgMock.transaction.mockImplementation((callback: any) => {
      const result = transactionTail.then(() =>
        callback({ query: clientQueryMock }),
      );
      transactionTail = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    });
    jest
      .spyOn(service as any, "computePayloadHash")
      .mockReturnValue("fixed-hash");
    receiptsRepositoryMock.findByEventId.mockImplementation(
      async () => receipt,
    );
    receiptsRepositoryMock.insertProcessingReceipt.mockImplementation(
      async (input: Record<string, unknown>) => {
        receipt = {
          receipt_id: input.receiptId,
          event_id: event.eventId,
          event_type: event.eventType,
          user_id: user.id,
          payload_hash: "fixed-hash",
          status: "processing",
          processed_at: null,
        };
      },
    );
    receiptsRepositoryMock.markProcessed.mockImplementation(
      async (_receiptId: string, _response: string, processedAt: string) => {
        receipt = {
          ...receipt,
          status: "processed",
          processed_at: processedAt,
        };
      },
    );
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process: jest.fn().mockImplementation(async () => {
        businessEffects += 1;
        return { accepted: true };
      }),
    });

    const [first, second] = await Promise.all([
      service.pushEvents(user, { events: [event] }),
      service.pushEvents(user, { events: [event] }),
    ]);

    expect([
      first.acknowledgements[0].status,
      second.acknowledgements[0].status,
    ]).toEqual(["processed", "duplicate"]);
    expect(businessEffects).toBe(1);
  });

  it("rejeita somente o ator fora do escopo e continua o restante do lote", async () => {
    receiptsRepositoryMock.findByEventId.mockResolvedValue(null);
    receiptsRepositoryMock.insertProcessingReceipt.mockResolvedValue(undefined);
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process: jest.fn().mockResolvedValue({ accepted: true }),
    });
    const secondEvent = {
      ...event,
      eventId: "59f4bd52-b9ef-4557-a315-bb1c8e357282",
    };
    const resolveActor = jest
      .fn()
      .mockRejectedValueOnce(new ForbiddenException("Autor fora do escopo."))
      .mockResolvedValueOnce(user);

    const response = await service.pushDeviceEvents(
      { events: [event, secondEvent] },
      resolveActor,
    );

    expect(response.acknowledgements.map((ack) => ack.status)).toEqual([
      "permanent_error",
      "processed",
    ]);
    expect(response.acknowledgements[0].errorCode).toBe(
      "event_actor_forbidden",
    );
    expect(response.summary.permanentErrors).toBe(1);
    expect(response.summary.processed).toBe(1);
  });

  it("mantem resposta individual por eventId quando o evento do meio falha", async () => {
    receiptsRepositoryMock.findByEventId.mockResolvedValue(null);
    receiptsRepositoryMock.insertProcessingReceipt.mockResolvedValue(undefined);
    const events = [
      event,
      { ...event, eventId: "59f4bd52-b9ef-4557-a315-bb1c8e357282" },
      { ...event, eventId: "a0934339-ffb5-487c-bf3d-b7929729ff86" },
    ];
    processorRegistryMock.resolve.mockReturnValue({
      canHandle: () => true,
      process: jest.fn().mockImplementation(async ({ event: currentEvent }) => {
        if (currentEvent.eventId === events[1].eventId) {
          throw new MobileSyncPermanentError(
            "invalid_event",
            "Evento invalido.",
          );
        }
        return { accepted: true };
      }),
    });

    const response = await service.pushEvents(user, { events });

    expect(
      response.acknowledgements.map((ack) => [ack.eventId, ack.status]),
    ).toEqual([
      [events[0].eventId, "processed"],
      [events[1].eventId, "permanent_error"],
      [events[2].eventId, "processed"],
    ]);
    expect(response.summary).toEqual({
      processed: 2,
      duplicates: 0,
      temporaryErrors: 0,
      permanentErrors: 1,
    });
  });
});
