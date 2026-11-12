import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { isUUID } from "class-validator";
import {
  STOCK_WRITE_OFFS,
  isWriteOffMovementDate,
  StockWriteOffService,
} from "src/adm/stock-write-off/stock-write-off.service";
import {
  MobileSyncPermanentError,
  MobileSyncTemporaryError,
} from "../mobile-sync.errors";
import {
  MobileSyncEventProcessor,
  MobileSyncProcessorContext,
} from "../mobile-sync.types";

function isErpId(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= 2147483647
  );
}

@Injectable()
export class StockWriteOffItemRecordedProcessor
  implements MobileSyncEventProcessor
{
  constructor(private readonly writeOff: StockWriteOffService) {}

  canHandle(eventType: string) {
    return (
      eventType === STOCK_WRITE_OFFS.breakage.eventType ||
      eventType === STOCK_WRITE_OFFS.loss.eventType
    );
  }

  async process({ event, user, client }: MobileSyncProcessorContext) {
    const routine =
      event.eventType === STOCK_WRITE_OFFS.loss.eventType ? "loss" : "breakage";
    const config = STOCK_WRITE_OFFS[routine];
    const { storeId } = event;
    const {
      productId,
      reasonId,
      movementDate,
      movementType,
      quantityInput,
      packageCount,
      observation,
    } = event.payload ?? {};
    const dependsOnEventIds = event.payload?.dependsOnEventIds ?? [];
    if (
      event.schemaVersion !== 1 ||
      !isErpId(storeId) ||
      !isErpId(productId) ||
      !isErpId(reasonId) ||
      !isWriteOffMovementDate(movementDate) ||
      (movementType !== "add" && movementType !== "remove") ||
      typeof quantityInput !== "number" ||
      !Number.isFinite(quantityInput) ||
      quantityInput <= 0 ||
      typeof packageCount !== "number" ||
      !Number.isSafeInteger(packageCount) ||
      packageCount <= 0 ||
      typeof observation !== "string" ||
      observation.length > 200 ||
      observation.includes("\u0000") ||
      !Array.isArray(dependsOnEventIds) ||
      dependsOnEventIds.length > 500 ||
      (movementType === "add" && dependsOnEventIds.length > 0) ||
      dependsOnEventIds.some(
        (id) =>
          typeof id !== "string" ||
          !isUUID(id) ||
          id.toLowerCase() === event.eventId.toLowerCase(),
      )
    ) {
      throw new MobileSyncPermanentError(
        `${routine}_invalid_payload`,
        `Dados de lançamento de ${config.label} inválidos.`,
      );
    }
    if (!isErpId(user.codigoUsuarioVrMaster)) {
      throw new MobileSyncPermanentError(
        `${routine}_actor_required`,
        "O operador precisa de um usuário VRMaster vinculado.",
      );
    }

    try {
      await this.writeOff.assertStorePermission(routine, user.id, storeId);
      if (dependsOnEventIds.length > 0) {
        const additionIds = [
          ...new Set(dependsOnEventIds.map((id: string) => id.toLowerCase())),
        ];
        const result = await client.query<{
          status: string;
          error_message: string | null;
        }>(
          `
          SELECT status, error_message FROM pdtconnect.mobile_event_receipts
          WHERE event_id = ANY($1::uuid[]) AND user_id = $2 AND store_id = $3 AND event_type = $4
            AND device_id IS NOT DISTINCT FROM $5
            AND request_payload_json->'payload' @> $6::jsonb
        `,
          [
            additionIds,
            user.id,
            storeId,
            config.eventType,
            event.deviceId ?? null,
            JSON.stringify({
              productId,
              reasonId,
              movementDate,
              movementType: "add",
            }),
          ],
        );
        const rejected = result.rows.find(
          (addition) => addition.status === "permanent_error",
        );
        if (rejected) {
          throw new MobileSyncPermanentError(
            `${routine}_addition_rejected`,
            `Adição anterior recusada. ${rejected.error_message ?? "Confira o lançamento de origem."}`,
          );
        }
        if (
          result.rows.length !== additionIds.length ||
          result.rows.some((addition) => addition.status !== "processed")
        ) {
          throw new MobileSyncTemporaryError(
            `${routine}_waiting_for_addition`,
            "Aguardando confirmação da adição anterior.",
          );
        }
      }
      const result = await this.writeOff.registerMobileEntry(
        routine,
        {
          storeId,
          productId,
          reasonId,
          movementDate,
          movementType,
          quantityInput,
          packageCount,
          observation: observation.trim(),
          codigoUsuarioVrMaster: user.codigoUsuarioVrMaster,
        },
        client,
      );
      return { accepted: true, domain: routine, ...result };
    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw new MobileSyncPermanentError(
          `${routine}_store_forbidden`,
          error.message,
        );
      }
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw new MobileSyncPermanentError(
          `${routine}_rejected`,
          error.message,
        );
      }
      throw error;
    }
  }
}
