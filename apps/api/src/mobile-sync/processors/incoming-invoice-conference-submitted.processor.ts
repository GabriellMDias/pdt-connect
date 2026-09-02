import { BadRequestException, Injectable } from "@nestjs/common";
import { NotaFiscalEntradaService } from "src/adm/nota-fiscal-entrada/nota-fiscal-entrada.service";
import { MobileSyncPermanentError } from "../mobile-sync.errors";
import {
  MobileSyncEventProcessor,
  MobileSyncProcessorContext,
} from "../mobile-sync.types";

export const INCOMING_INVOICE_CONFERENCE_SUBMITTED_EVENT_TYPE =
  "incoming_invoice.conference.submitted";

type IncomingInvoiceValidityPayload = {
  dataValidade?: unknown;
  quantidade?: unknown;
};

type IncomingInvoiceItemPayload = {
  id_produto?: unknown;
  codigobarras?: unknown;
  tipoEmbalagem?: unknown;
  quantidade?: unknown;
  total?: unknown;
  qtdembalagem?: unknown;
  pesoCaixa?: unknown;
  temperatura?: unknown;
  validades?: unknown;
};

type IncomingInvoiceConferencePayload = {
  senha?: unknown;
  quantidadePaletes?: unknown;
  appVersion?: unknown;
  items?: unknown;
};

function toNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !value.trim()) return Number.NaN;
  return Number(value);
}

@Injectable()
export class IncomingInvoiceConferenceSubmittedProcessor
  implements MobileSyncEventProcessor
{
  constructor(
    private readonly notaFiscalEntradaService: NotaFiscalEntradaService,
  ) {}

  canHandle(eventType: string): boolean {
    return eventType === INCOMING_INVOICE_CONFERENCE_SUBMITTED_EVENT_TYPE;
  }

  async process(context: MobileSyncProcessorContext): Promise<unknown> {
    if (![1, 2, 3, 4].includes(context.event.schemaVersion)) {
      throw new MobileSyncPermanentError(
        "incoming_invoice_unsupported_schema",
        "Versão do contrato da NF de entrada não suportada.",
      );
    }

    const storeId = Number(context.event.storeId);
    if (!Number.isInteger(storeId) || storeId <= 0) {
      throw new MobileSyncPermanentError(
        "incoming_invoice_store_required",
        "Evento de NF de entrada exige storeId válido no envelope autenticado.",
      );
    }

    const codigoUsuarioVrMaster = Number(context.user.codigoUsuarioVrMaster);
    if (
      !Number.isInteger(codigoUsuarioVrMaster) ||
      codigoUsuarioVrMaster <= 0
    ) {
      throw new MobileSyncPermanentError(
        "incoming_invoice_user_required",
        "O usuário autenticado não possui vínculo válido com o VRMaster.",
      );
    }

    const payload = (context.event.payload ??
      {}) as IncomingInvoiceConferencePayload;
    if (typeof payload.senha !== "string" || !/^\d+$/.test(payload.senha)) {
      throw new MobileSyncPermanentError(
        "incoming_invoice_invalid_password",
        "A senha da NF de entrada deve conter somente dígitos.",
      );
    }
    const password = Number(payload.senha);
    if (!Number.isSafeInteger(password) || password < 0) {
      throw new MobileSyncPermanentError(
        "incoming_invoice_invalid_password",
        "A senha da NF de entrada não pode ser convertida para inteiro.",
      );
    }

    const palletQuantity =
      payload.quantidadePaletes == null
        ? null
        : toNumber(payload.quantidadePaletes);
    const appVersion =
      typeof payload.appVersion === "string" ? payload.appVersion.trim() : "";
    if (!appVersion || appVersion.length > 40) {
      throw new MobileSyncPermanentError(
        "incoming_invoice_invalid_app_version",
        "A versão do aplicativo é obrigatória para transmitir a NF de entrada.",
      );
    }
    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      throw new MobileSyncPermanentError(
        "incoming_invoice_items_required",
        "A NF de entrada deve possuir ao menos um item.",
      );
    }

    const items = payload.items.map((rawItem) => {
      const item = (rawItem ?? {}) as IncomingInvoiceItemPayload;
      const usesCollectorFieldSemantics = context.event.schemaVersion >= 2;
      const validities = Array.isArray(item.validades)
        ? item.validades.map((rawValidity) => {
            const validity = (rawValidity ??
              {}) as IncomingInvoiceValidityPayload;
            return {
              expirationDate:
                typeof validity.dataValidade === "string"
                  ? validity.dataValidade.trim()
                  : "",
              quantity: toNumber(validity.quantidade),
            };
          })
        : null;

      if (!validities) {
        throw new MobileSyncPermanentError(
          "incoming_invoice_invalid_validities",
          "As validades do item da NF de entrada devem ser uma lista.",
        );
      }

      return {
        productId: toNumber(item.id_produto),
        barcode:
          item.codigobarras == null
            ? null
            : String(item.codigobarras).trim() || null,
        packagingType:
          context.event.schemaVersion >= 4 &&
          typeof item.tipoEmbalagem === "string"
            ? item.tipoEmbalagem.trim() || null
            : null,
        quantity: usesCollectorFieldSemantics
          ? toNumber(item.quantidade)
          : toNumber(item.total),
        total: toNumber(item.total),
        packageQuantity: toNumber(item.qtdembalagem),
        boxWeight: toNumber(item.pesoCaixa),
        temperature:
          item.temperatura == null ? null : toNumber(item.temperatura),
        validities,
      };
    });

    try {
      const result = await this.notaFiscalEntradaService.registerConference(
        {
          storeId,
          codigoUsuarioVrMaster,
          password,
          palletQuantity,
          appVersion,
          aggregationMode:
            context.event.schemaVersion >= 3
              ? "total_by_last_package"
              : "legacy_quantity",
          items,
        },
        context.client,
      );

      return {
        accepted: true,
        domain: "incoming_invoice",
        storeId,
        password: result.password,
        collectedItemCount: result.collectedItemCount,
        groupedProductCount: result.groupedProductCount,
        validityCount: result.validityCount,
        products: result.products,
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw new MobileSyncPermanentError(
          "incoming_invoice_invalid_payload",
          error.message,
        );
      }
      throw error;
    }
  }
}
