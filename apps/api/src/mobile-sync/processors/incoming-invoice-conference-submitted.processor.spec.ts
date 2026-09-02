import { BadRequestException } from "@nestjs/common";
import { MobileSyncPermanentError } from "../mobile-sync.errors";
import {
  INCOMING_INVOICE_CONFERENCE_SUBMITTED_EVENT_TYPE,
  IncomingInvoiceConferenceSubmittedProcessor,
} from "./incoming-invoice-conference-submitted.processor";

describe("IncomingInvoiceConferenceSubmittedProcessor", () => {
  const notaFiscalEntradaService = {
    registerConference: jest.fn(),
  };
  const processor = new IncomingInvoiceConferenceSubmittedProcessor(
    notaFiscalEntradaService as never,
  );
  const client = { query: jest.fn() };
  const context = {
    event: {
      eventId: "2cc3143a-e989-4fd8-9e0e-02ab508757ea",
      eventType: INCOMING_INVOICE_CONFERENCE_SUBMITTED_EVENT_TYPE,
      storeId: 3,
      schemaVersion: 4,
      payload: {
        senha: "000123",
        quantidadePaletes: 4,
        appVersion: "2.7.0",
        id_loja: 999,
        id_usuario: 999,
        items: [
          {
            id_produto: 20,
            codigobarras: "07891234567890",
            tipoEmbalagem: "UNIDADE",
            quantidade: 4,
            total: 120,
            qtdembalagem: 30,
            pesoCaixa: 0.5,
            temperatura: -2.5,
            validades: [
              { dataValidade: "2027-12-31", quantidade: 60 },
              { dataValidade: "2028-01-31", quantidade: 60 },
            ],
          },
        ],
      },
    },
    user: {
      id: 10,
      email: "user@test.com",
      permissions: [],
      codigoUsuarioVrMaster: 501,
    },
    client,
    receiptId: "receipt-1",
    receivedAt: "2026-08-07T12:00:00.000Z",
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("usa loja e usuário autenticados e converte o contrato completo", async () => {
    notaFiscalEntradaService.registerConference.mockResolvedValue({
      password: 123,
      collectedItemCount: 1,
      groupedProductCount: 1,
      validityCount: 2,
      products: [{ productId: 20, collectorId: 701 }],
    });

    const result = await processor.process(context as never);

    expect(notaFiscalEntradaService.registerConference).toHaveBeenCalledWith(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 123,
        palletQuantity: 4,
        appVersion: "2.7.0",
        aggregationMode: "total_by_last_package",
        items: [
          {
            productId: 20,
            barcode: "07891234567890",
            packagingType: "UNIDADE",
            quantity: 4,
            total: 120,
            packageQuantity: 30,
            boxWeight: 0.5,
            temperature: -2.5,
            validities: [
              { expirationDate: "2027-12-31", quantity: 60 },
              { expirationDate: "2028-01-31", quantity: 60 },
            ],
          },
        ],
      },
      client,
    );
    expect(result).toEqual({
      accepted: true,
      domain: "incoming_invoice",
      storeId: 3,
      password: 123,
      collectedItemCount: 1,
      groupedProductCount: 1,
      validityCount: 2,
      products: [{ productId: 20, collectorId: 701 }],
    });
  });

  it("mantém compatibilidade com eventos antigos do contrato v1", async () => {
    notaFiscalEntradaService.registerConference.mockResolvedValue({
      password: 123,
      collectedItemCount: 1,
      groupedProductCount: 1,
      validityCount: 0,
      products: [{ productId: 20, collectorId: 701 }],
    });

    await processor.process({
      ...context,
      event: {
        ...context.event,
        schemaVersion: 1,
        payload: {
          ...context.event.payload,
          items: [
            {
              ...context.event.payload.items[0],
              quantidade: 1,
              total: 9,
              qtdembalagem: 10,
              validades: [],
            },
          ],
        },
      },
    } as never);

    expect(notaFiscalEntradaService.registerConference).toHaveBeenCalledWith(
      expect.objectContaining({
        aggregationMode: "legacy_quantity",
        items: [
          expect.objectContaining({
            productId: 20,
            packagingType: null,
            quantity: 9,
            total: 9,
            packageQuantity: 10,
          }),
        ],
      }),
      client,
    );
  });

  it("preserva paletes e temperatura opcionais como null", async () => {
    notaFiscalEntradaService.registerConference.mockResolvedValue({
      password: 123,
      collectedItemCount: 1,
      groupedProductCount: 1,
      validityCount: 0,
      products: [{ productId: 20, collectorId: 701 }],
    });

    await processor.process({
      ...context,
      event: {
        ...context.event,
        payload: {
          ...context.event.payload,
          quantidadePaletes: null,
          items: [
            {
              ...context.event.payload.items[0],
              temperatura: null,
              validades: [],
            },
          ],
        },
      },
    } as never);

    expect(notaFiscalEntradaService.registerConference).toHaveBeenCalledWith(
      expect.objectContaining({
        palletQuantity: null,
        items: [expect.objectContaining({ temperature: null, validities: [] })],
      }),
      client,
    );
  });

  it("converte validação do serviço em erro permanente", async () => {
    notaFiscalEntradaService.registerConference.mockRejectedValue(
      new BadRequestException("Data de validade inválida na NF de entrada."),
    );

    await expect(processor.process(context as never)).rejects.toEqual(
      expect.objectContaining<Partial<MobileSyncPermanentError>>({
        code: "incoming_invoice_invalid_payload",
      }),
    );
  });

  it.each(["", "12A3", "-1", "1.5"])(
    "rejeita senha inválida %p",
    async (senha) => {
      await expect(
        processor.process({
          ...context,
          event: {
            ...context.event,
            payload: { ...context.event.payload, senha },
          },
        } as never),
      ).rejects.toMatchObject({ code: "incoming_invoice_invalid_password" });
    },
  );
});
