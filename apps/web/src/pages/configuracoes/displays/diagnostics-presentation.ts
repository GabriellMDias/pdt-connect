import type { DisplayConnectionStatus, DisplayStorageHealth } from "./types";

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

export function formatBytes(value: string | number | null): string {
  if (value === null) return "-";
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return "-";
  if (bytes === 0) return "0 MB";

  const unitIndex = Math.min(
    Math.max(2, Math.floor(Math.log(bytes) / Math.log(1024))),
    BYTE_UNITS.length - 1,
  );
  const normalized = bytes / 1024 ** unitIndex;
  return `${normalized.toLocaleString("pt-BR", {
    maximumFractionDigits: normalized >= 100 ? 0 : 1,
  })} ${BYTE_UNITS[unitIndex]}`;
}

export function formatPercentage(value: number | null): string {
  return value === null
    ? "-"
    : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

export function connectionLabel(status: DisplayConnectionStatus): string {
  if (status === "ONLINE") return "Online";
  if (status === "NOT_LINKED") return "Não vinculado";
  return "Offline";
}

export function connectionClassName(status: DisplayConnectionStatus): string {
  if (status === "ONLINE") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
  }
  if (status === "NOT_LINKED") {
    return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200";
  }
  return "border-neutral-300 bg-neutral-100 text-neutral-600 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-300";
}

export function storageHealthLabel(health: DisplayStorageHealth): string {
  if (health === "HEALTHY") return "Saudável";
  if (health === "ATTENTION") return "Atenção";
  if (health === "CRITICAL") return "Crítico";
  return "Sem dados";
}

export function storageHealthClassName(health: DisplayStorageHealth): string {
  if (health === "HEALTHY") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
  }
  if (health === "ATTENTION") {
    return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
  }
  if (health === "CRITICAL") {
    return "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200";
  }
  return "border-neutral-300 bg-neutral-100 text-neutral-600 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-300";
}
