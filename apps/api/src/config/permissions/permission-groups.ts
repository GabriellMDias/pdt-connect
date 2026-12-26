const PREFIX_GROUP_MAP: Record<string, string> = {
  users: "configuracoes/cadastro/usuarios",
  stores: "configuracoes/cadastro/lojas",
  "cost-center-types": "configuracoes/cadastro/tipos-centro-custo",
  permissions: "configuracoes/permissoes",
  parameters: "configuracoes/parametros",
  "data-dictionary": "configuracoes/dicionario-de-dados",
  reports: "configuracoes/relatorios",
  dashboards: "Dashboards",
  dbScripts: "configuracoes/acoes-agendadas/scripts-bd",
  codeJobs: "configuracoes/acoes-agendadas/jobs",
  storage: "configuracoes/arquivos",
  dre: "administrativo/dre",
  "cost-center-comparative": "administrativo/gestao-a-vista",
  "curva-abc": "administrativo/curva-abc",
  "venda-diaria-centro-custo": "administrativo/venda-diaria-centro-custo",
  "controle-quebras": "administrativo/controle-quebras",
  ruptura: "administrativo/ruptura-interna",
  expense: "administrativo/despesas",
  "stock-analysis": "estoque/analises",
  "stock-consumption": "estoque/consumo",
  "stock-breakage": "estoque/quebra",
  "stock-loss": "estoque/perda",
  sped: "fiscal/obrigacoes/sped",
  "top-restrictions": "fiscal/restricoes-top",
  "accounting-reconc": "contabil/conciliacao-contabil",
  "fluxo-mensal": "financeiro/fluxo-mensal",
  "fluxo-real": "financeiro/fluxo-real",
  "mobile-devices": "configuracoes/mobile/dispositivos",
  "mobile-device-audit": "configuracoes/mobile/dispositivos",
  "mobile-device-sessions": "configuracoes/mobile/dispositivos",
  displays: "configuracoes/displays",
  "display-media": "configuracoes/displays",
  "display-product-listings": "configuracoes/displays",
  "display-releases": "configuracoes/displays",
  "ia-mns": "ia-mns",
  "okr-compradores": "administrativo/okr-compradores",
};

export function permissionPrefix(code: string): string {
  const idx = code.indexOf(":");
  return idx > -1 ? code.slice(0, idx) : code;
}

export function getPermissionGroupPath(code: string): string {
  const prefix = permissionPrefix(code);
  return PREFIX_GROUP_MAP[prefix] ?? `geral/${prefix || "outros"}`;
}
