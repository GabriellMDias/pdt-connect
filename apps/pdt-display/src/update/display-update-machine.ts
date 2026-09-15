import type { DisplayUpdaterPhase, DisplayUpdaterState } from "./types";

export type DisplayUpdaterOperation = "CHECK" | "DOWNLOAD" | "INSTALL";

export type ActiveDisplayUpdaterOperation = {
  kind: DisplayUpdaterOperation;
  versionCode: number | null;
};

const CHECK_BLOCKING_PHASES = new Set<DisplayUpdaterPhase>([
  "CHECKING",
  "AVAILABLE",
  "DOWNLOADING",
  "VALIDATING",
  "READY_TO_INSTALL",
  "PERMISSION_REQUIRED",
  "OPENING_INSTALLER",
]);

export function canStartDisplayUpdateCheck(
  phase: DisplayUpdaterPhase,
): boolean {
  return !CHECK_BLOCKING_PHASES.has(phase);
}

export function telemetryStateForUpdaterPhase(
  phase: DisplayUpdaterPhase,
): DisplayUpdaterState {
  if (phase === "AVAILABLE" || phase === "PERMISSION_REQUIRED") {
    return "AVAILABLE";
  }
  if (phase === "DOWNLOADING" || phase === "VALIDATING") {
    return "DOWNLOADING";
  }
  if (phase === "READY_TO_INSTALL" || phase === "OPENING_INSTALLER") {
    return "READY";
  }
  if (phase === "ERROR") return "ERROR";
  return "IDLE";
}

/**
 * Gate compartilhado pelo processo JS. Ele continua protegendo o updater caso
 * o componente React seja recriado enquanto uma operação assíncrona termina.
 */
export class DisplayUpdateSingleFlight {
  private active: ActiveDisplayUpdaterOperation | null = null;

  tryStart(
    kind: DisplayUpdaterOperation,
    versionCode: number | null = null,
  ): boolean {
    if (this.active) return false;
    this.active = { kind, versionCode };
    return true;
  }

  finish(
    kind: DisplayUpdaterOperation,
    versionCode: number | null = null,
  ): void {
    if (
      this.active?.kind === kind &&
      this.active.versionCode === versionCode
    ) {
      this.active = null;
    }
  }

  snapshot(): ActiveDisplayUpdaterOperation | null {
    return this.active ? { ...this.active } : null;
  }
}

export const displayUpdateSingleFlight = new DisplayUpdateSingleFlight();
