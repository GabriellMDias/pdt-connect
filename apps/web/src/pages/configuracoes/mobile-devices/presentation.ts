import type { MobileDeviceStatus } from "./types.ts";

type PermissionGrant = { code: string; global: boolean; stores: number[] };

export function formatDateTime(value?: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("pt-BR");
}

export function statusLabel(status: MobileDeviceStatus): string {
  switch (status) {
    case "ACTIVE":
      return "Ativo";
    case "REVOKED":
      return "Revogado";
    case "BLOCKED":
      return "Bloqueado";
  }
}

export function statusClassName(status: MobileDeviceStatus): string {
  switch (status) {
    case "ACTIVE":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
    case "REVOKED":
      return "border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-neutral-600 dark:bg-neutral-700/50 dark:text-neutral-200";
    case "BLOCKED":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200";
  }
}

export function registrationSourceLabel(value: string): string {
  switch (value.toLocaleLowerCase("pt-BR")) {
    case "automatic":
      return "Automático";
    case "user":
      return "Provisionamento";
    default:
      return value || "-";
  }
}

export function platformLabel(value: string): string {
  switch (value.toLocaleLowerCase("pt-BR")) {
    case "android":
      return "Android";
    case "ios":
      return "iOS";
    default:
      return value || "-";
  }
}

export function hasPermission(
  permissions: Array<string | PermissionGrant>,
  userId: number | null,
  code: string,
): boolean {
  if (userId === 0) return true;
  return permissions.some((permission) => {
    if (typeof permission === "string") {
      return (
        permission === "*" ||
        permission === "all" ||
        permission === code ||
        permission === `${code.split(":")[0]}:*`
      );
    }
    return (
      permission.code === code &&
      (permission.global || permission.stores.length > 0)
    );
  });
}

export function localDateYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
