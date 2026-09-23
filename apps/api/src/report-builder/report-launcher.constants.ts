export const REPORT_LAUNCHER_MENU_KEYS = [
  "administrative",
  "stock",
  "accounting",
  "financial",
  "fiscal",
  "settings",
  "settings.reports",
] as const;

export const REPORT_LAUNCHER_ICON_KEYS = [
  "assessment",
  "description",
  "table-chart",
  "analytics",
  "receipt-long",
  "query-stats",
] as const;

export type ReportLauncherMenuKey = (typeof REPORT_LAUNCHER_MENU_KEYS)[number];
export type ReportLauncherIconKey = (typeof REPORT_LAUNCHER_ICON_KEYS)[number];
