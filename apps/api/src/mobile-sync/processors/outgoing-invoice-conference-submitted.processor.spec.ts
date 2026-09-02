import { BadRequestException } from "@nestjs/common";
import { MobileSyncPermanentError } from "../mobile-sync.errors";
import {
  OUTGOING_INVOICE_CONFERENCE_SUBMITTED_EVENT_TYPE,
  OutgoingInvoiceConferenceSubmittedProcessor,
} from "./outgoing-invoice-conference-submitted.processor";

describe("OutgoingInvoiceConferenceSubmittedProcessor", () => {
  const notaFiscalSaidaService = {
    registerConference: jest.fn(),
  };
  const processor = new OutgoingInvoiceConferenceSubmittedProcessor(
    notaFiscalSaidaService as never,
  );
  const client = { query: jest.fn() };
  const context = {
    event: {
      eventId: "6d35fc53-c87e-4766-b3f6-70d43f112f8c",
      eventType: OUTGOING_INVOICE_CONFERENCE_SUBMITTED_EVENT_TYPE,
      storeId: 3,
      schemaVersion: 4,
      payload: {
        senha: "000123",
        appVersion: "2.7.0",
        id_loja: 999,
        id_usuario: 999,
        items: [
          {
            id_produto: 20,
            tipoEmbalagem: "UNIDADE",
            quantidade: 2,
            total: 4,
            qtdembalagem: 2,
          },
          {
            id_produto: 20,
            tipoEmbalagem: "UNIDADE",
            quantidade: 5,
            total: 15,
            qtdembalagem: 3,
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
    receivedAt: "2026-08-04T12:00:00.000Z",
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("usa loja e usuário autenticados e converte a senha após validar", async () => {
    notaFiscalSaidaService.registerConference.mockResolvedValue({
      password: 123,
      collectedItemCount: 2,
      groupedProductCount: 1,
    });

    const result = await processor.process(context as never);

    expect(notaFiscalSaidaService.registerConference).toHaveBeenCalledWith(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 123,
        appVersion: "2.7.0",
        aggregationMode: "total_by_last_package",
        items: [
          {
            productId: 20,
            packagingType: "UNIDADE",
            quantity: 2,
            total: 4,
            packageQuantity: 2,
          },
          {
            productId: 20,
            packagingType: "UNIDADE",
            quantity: 5,
            total: 15,
            packageQuantity: 3,
          },
        ],
      },
      client,
    );
    expect(result).toEqual({
      accepted: true,
      domain: "outgoing_invoice",
      storeId: 3,
      password: 123,
      collectedItemCount: 2,
      groupedProductCount: 1,
    });
  });

  it("mantém compatibilidade com eventos antigos do contrato v1", async () => {
    notaFiscalSaidaService.registerConference.mockResolvedValue({
      password: 123,
      collectedItemCount: 1,
      groupedProductCount: 1,
    });

    await processor.process({
      ...context,
      event: {
        ...context.event,
        schemaVersion: 1,
        payload: {
          ...context.event.payload,
          items: [{ id_produto: 20, total: 9, qtdembalagem: 10 }],
        },
      },
    } as never);

    expect(notaFiscalSaidaService.registerConference).toHaveBeenCalledWith(
      expect.objectContaining({
        aggregationMode: "legacy_quantity",
        items: [
          {
            productId: 20,
            packagingType: null,
            quantity: 9,
            total: 9,
            packageQuantity: 10,
          },
        ],
      }),
      client,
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
      ).rejects.toMatchObject({ code: "outgoing_invoice_invalid_password" });
    },
  );

  it("converte validação do serviço em erro permanente", async () => {
    notaFiscalSaidaService.registerConference.mockRejectedValue(
      new BadRequestException("Total inválido na NF de saída."),
    );

    await expect(processor.process(context as never)).rejects.toEqual(
      expect.objectContaining<Partial<MobileSyncPermanentError>>({
        code: "outgoing_invoice_invalid_payload",
      }),
    );
  });

  it("rejeita contrato sem versão do aplicativo", async () => {
    await expect(
      processor.process({
        ...context,
        event: {
          ...context.event,
          payload: { ...context.event.payload, appVersion: "" },
        },
      } as never),
    ).rejects.toMatchObject({ code: "outgoing_invoice_invalid_app_version" });
  });
});
