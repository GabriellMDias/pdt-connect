export const reportLauncherMenuTargets = [
  { key: "administrative", path: ["Administrativo"] },
  {
    key: "administrative.rupture",
    path: ["Administrativo", "Ruptura Interna"],
  },
  { key: "stock", path: ["Estoque"] },
  { key: "accounting", path: ["Contábil"] },
  { key: "financial", path: ["Financeiro"] },
  { key: "fiscal", path: ["Fiscal"] },
  { key: "fiscal.obligations", path: ["Fiscal", "Obrigações Fiscais"] },
  { key: "settings", path: ["Configurações"] },
  { key: "settings.registration", path: ["Configurações", "Cadastro"] },
  { key: "settings.fiscal", path: ["Configurações", "Fiscal"] },
  { key: "settings.scheduled", path: ["Configurações", "Ações Agendadas"] },
  { key: "settings.mobile", path: ["Configurações", "Mobile"] },
  { key: "settings.displays", path: ["Configurações", "Displays"] },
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

export type LauncherMenuSection = {
  id: string;
  key: string;
  parentMenuKey: string | null;
  label: string;
  iconKey: string;
  sortOrder: number;
};

export function launcherMenuTargets(sections: LauncherMenuSection[]) {
  const targets: Array<{ key: string; path: string[] }> = [
    ...reportLauncherMenuTargets.map((item) => ({
      key: item.key,
      path: [...item.path],
    })),
  ];
  const byKey = new Map(sections.map((section) => [section.key, section]));
  const staticPaths = new Map(targets.map((item) => [item.key, item.path]));
  const pathFor = (
    key: string,
    visited = new Set<string>(),
  ): string[] | null => {
    const staticPath = staticPaths.get(key);
    if (staticPath) return staticPath;
    const section = byKey.get(key);
    if (!section || visited.has(key)) return null;
    if (!section.parentMenuKey) return [section.label];
    visited.add(key);
    const parent = pathFor(section.parentMenuKey, visited);
    return parent ? [...parent, section.label] : null;
  };
  for (const section of sections) {
    const path = pathFor(section.key);
    if (path) targets.push({ key: section.key, path });
  }
  return targets;
}
