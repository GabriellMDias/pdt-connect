export const reportLauncherMenuTargets = [
  { key: "administrative", path: ["Administrativo"] },
  { key: "stock", path: ["Estoque"] },
  { key: "accounting", path: ["Contábil"] },
  { key: "financial", path: ["Financeiro"] },
  { key: "fiscal", path: ["Fiscal"] },
  { key: "settings", path: ["Configurações"] },
  {
    key: "settings.reports",
    path: ["Configurações", "Relatórios"],
  },
] as const;

export const reportLauncherIcons = [
  { key: "assessment", label: "Relatório" },
  { key: "description", label: "Documento" },
  { key: "table-chart", label: "Tabela" },
  { key: "analytics", label: "Análise" },
  { key: "receipt-long", label: "Listagem" },
  { key: "query-stats", label: "Indicadores" },
] as const;

export type ReportLauncherMenuKey =
  (typeof reportLauncherMenuTargets)[number]["key"];
export type ReportLauncherIconKey = (typeof reportLauncherIcons)[number]["key"];
