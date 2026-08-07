import type { LocalNotaFiscalEntradaConference } from "@/src/features/nota-fiscal-entrada/types";

export function isNotaFiscalEntradaRetransmittable(
  conference: Pick<
    LocalNotaFiscalEntradaConference,
    "syncStatus" | "pendingItemCount"
  >,
): boolean {
  if (
    conference.syncStatus === "error_temporary" ||
    conference.syncStatus === "error_permanent"
  ) {
    return true;
  }

  return conference.syncStatus === "pending" && conference.pendingItemCount > 0;
}
