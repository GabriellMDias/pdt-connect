import { BadRequestException, Injectable } from "@nestjs/common";
import { NotaFiscalSaidaService } from "src/adm/nota-fiscal-saida/nota-fiscal-saida.service";
import { MobileSyncPermanentError } from "../mobile-sync.errors";
import {
  MobileSyncEventProcessor,
  MobileSyncProcessorContext,
} from "../mobile-sync.types";

export const OUTGOING_INVOICE_CONFERENCE_SUBMITTED_EVENT_TYPE =
  "outgoing_invoice.conference.submitted";

type OutgoingInvoiceItemPayload = {
  id_produto?: unknown;
  tipoEmbalagem?: unknown;
  quantidade?: unknown;
  total?: unknown;
  qtdembalagem?: unknown;
};

type OutgoingInvoiceConferencePayload = {
  senha?: unknown;
  appVersion?: unknown;
  items?: unknown;
};

function toNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !value.trim()) return Number.NaN;
  return Number(value);
}

@Injectable()
export class OutgoingInvoiceConferenceSubmittedProcessor
  implements MobileSyncEventProcessor
{
  constructor(
    private readonly notaFiscalSaidaService: NotaFiscalSaidaService,
  ) {}

  canHandle(eventType: string): boolean {
    return eventType === OUTGOING_INVOICE_CONFERENCE_SUBMITTED_EVENT_TYPE;
  }

  async process(context: MobileSyncProcessorContext): Promise<unknown> {
    if (![1, 2, 3, 4].includes(context.event.schemaVersion)) {
      throw new MobileSyncPermanentError(
        "outgoing_invoice_unsupported_schema",
        "Versão do contrato da NF de saída não suportada.",
      );
    }

    const storeId = Number(context.event.storeId);
    if (!Number.isInteger(storeId) || storeId <= 0) {
      throw new MobileSyncPermanentError(
        "outgoing_invoice_store_required",
        "Evento de NF de saída exige storeId válido no envelope autenticado.",
      );
    }

    const codigoUsuarioVrMaster = Number(context.user.codigoUsuarioVrMaster);
    if (
      !Number.isInteger(codigoUsuarioVrMaster) ||
      codigoUsuarioVrMaster <= 0
    ) {
      throw new MobileSyncPermanentError(
        "outgoing_invoice_user_required",
        "O usuário autenticado não possui vínculo válido com o VRMaster.",
      );
    }

    const payload = (context.event.payload ??
      {}) as OutgoingInvoiceConferencePayload;
    if (typeof payload.senha !== "string" || !/^\d+$/.test(payload.senha)) {
      throw new MobileSyncPermanentError(
        "outgoing_invoice_invalid_password",
        "A senha da NF de saída deve conter somente dígitos.",
      );
    }

    const password = Number(payload.senha);
    if (!Number.isSafeInteger(password) || password < 0) {
      throw new MobileSyncPermanentError(
        "outgoing_invoice_invalid_password",
        "A senha da NF de saída não pode ser convertida para inteiro.",
      );
    }

    const appVersion =
      typeof payload.appVersion === "string" ? payload.appVersion.trim() : "";
    if (!appVersion || appVersion.length > 40) {
      throw new MobileSyncPermanentError(
        "outgoing_invoice_invalid_app_version",
        "A versão do aplicativo é obrigatória para transmitir a NF de saída.",
      );
    }

    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      throw new MobileSyncPermanentError(
        "outgoing_invoice_items_required",
        "A NF de saída deve possuir ao menos um item.",
      );
    }

    const items = payload.items.map((rawItem) => {
      const item = (rawItem ?? {}) as OutgoingInvoiceItemPayload;
      return {
        productId: toNumber(item.id_produto),
        packagingType:
          context.event.schemaVersion >= 4 &&
          typeof item.tipoEmbalagem === "string"
            ? item.tipoEmbalagem.trim() || null
            : null,
        quantity:
          context.event.schemaVersion >= 2
            ? toNumber(item.quantidade)
            : toNumber(item.total),
        total: toNumber(item.total),
        packageQuantity: toNumber(item.qtdembalagem),
      };
    });

    try {
      const result = await this.notaFiscalSaidaService.registerConference(
        {
          storeId,
          codigoUsuarioVrMaster,
          password,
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
        domain: "outgoing_invoice",
        storeId,
        password: result.password,
        collectedItemCount: result.collectedItemCount,
        groupedProductCount: result.groupedProductCount,
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw new MobileSyncPermanentError(
          "outgoing_invoice_invalid_payload",
          error.message,
        );
      }

      throw error;
    }
  }
}
