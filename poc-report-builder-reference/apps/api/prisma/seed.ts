import { Prisma, PrismaClient } from "@prisma/client";
import type {
  JsonObject,
  ReportBandDefinition,
  ReportComponentDefinition,
  ReportComponentType,
  ReportField,
  ReportLayout,
  ReportPageConfig,
  ReportParameter,
  ReportVariable
} from "@poc-report-builder/shared";
import { ConnectionSecretService } from "../src/database-connections/connection-secret.service";

const prisma = new PrismaClient();
const secrets = new ConnectionSecretService();

const SAMPLE_CONNECTION_ID = "00000000-0000-4000-8000-000000000101";
const SAMPLE_REPORT_ID = "00000000-0000-4000-8000-000000000102";
const SAMPLE_VERSION_ID = "00000000-0000-4000-8000-000000000103";
const SAMPLE_REPORT_NAME = "Relatório de Vendas por Produto";

const pageConfig: ReportPageConfig = {
  size: "A4",
  orientation: "portrait",
  widthPx: 794,
  heightPx: 1123,
  marginTop: 32,
  marginRight: 32,
  marginBottom: 32,
  marginLeft: 32,
  gridSize: 8
};

const baseStyle: JsonObject = {
  fontFamily: "Inter",
  fontSize: 12,
  fontWeight: "normal",
  fontStyle: "normal",
  color: "#172033",
  backgroundColor: "transparent",
  borderColor: "#d7dee8",
  borderWidth: 0,
  textAlign: "left",
  verticalAlign: "middle",
  padding: 4
};

function component(
  id: string,
  type: ReportComponentType,
  x: number,
  y: number,
  width: number,
  height: number,
  props: JsonObject,
  style: JsonObject = {}
): ReportComponentDefinition {
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    zIndex: 1,
    locked: false,
    visible: true,
    style: { ...baseStyle, ...style },
    props
  };
}

function band(
  type: ReportBandDefinition["type"],
  height: number,
  components: ReportComponentDefinition[]
): ReportBandDefinition {
  return { id: type, type, height, components };
}

const summaryLabelStyle: JsonObject = {
  fontWeight: "bold",
  textAlign: "right",
  color: "#344256"
};

const summaryValueStyle: JsonObject = {
  fontWeight: "bold",
  textAlign: "right",
  color: "#12324a"
};

const layout: ReportLayout = {
  pageConfig,
  bands: [
    band("title", 72, [
      component(
        "sample-title",
        "staticText",
        0,
        8,
        730,
        48,
        { text: SAMPLE_REPORT_NAME },
        { fontSize: 24, fontWeight: "bold", color: "#12324a", padding: 0 }
      )
    ]),
    band("pageHeader", 64, [
      component("sample-period-label", "staticText", 0, 4, 56, 24, { text: "Período:" }, { fontWeight: "bold" }),
      component("sample-start-date", "parameterText", 56, 4, 88, 24, { expression: "$P{data_inicio}" }),
      component("sample-period-separator", "staticText", 144, 4, 24, 24, { text: "a" }, { textAlign: "center" }),
      component("sample-end-date", "parameterText", 168, 4, 88, 24, { expression: "$P{data_fim}" }),
      component("sample-store-label", "staticText", 0, 32, 56, 24, { text: "Loja:" }, { fontWeight: "bold" }),
      component("sample-store", "parameterText", 56, 32, 120, 24, { expression: "$P{id_loja}" }),
      component("sample-generated-label", "staticText", 500, 4, 72, 24, { text: "Gerado em:" }, { fontWeight: "bold" }),
      component("sample-generated-at", "dateTime", 572, 4, 158, 24, { format: "dd/MM/yyyy HH:mm" }, { textAlign: "right" })
    ]),
    band("columnHeader", 32, [
      component("sample-product-header", "staticText", 0, 0, 330, 32, { text: "Produto" }, headerStyle("left")),
      component("sample-store-header", "staticText", 330, 0, 140, 32, { text: "Loja" }, headerStyle("left")),
      component("sample-quantity-header", "staticText", 470, 0, 90, 32, { text: "Quantidade" }, headerStyle("right")),
      component("sample-value-header", "staticText", 560, 0, 170, 32, { text: "Valor total" }, headerStyle("right"))
    ]),
    band("detail", 32, [
      component("sample-product-field", "fieldText", 0, 0, 330, 32, { expression: "$F{produto}" }, detailStyle("left")),
      component("sample-store-field", "fieldText", 330, 0, 140, 32, { expression: "$F{loja}" }, detailStyle("left")),
      component("sample-quantity-field", "fieldText", 470, 0, 90, 32, { expression: "$F{quantidade}" }, detailStyle("right")),
      component("sample-value-field", "fieldText", 560, 0, 170, 32, { expression: "$F{valor_total}" }, detailStyle("right"))
    ]),
    band("columnFooter", 8, []),
    band("pageFooter", 40, [
      component(
        "sample-page-number",
        "pageNumber",
        530,
        8,
        200,
        24,
        { expression: "Página $PAGE_NUMBER de $TOTAL_PAGES" },
        { color: "#516174", textAlign: "right" }
      )
    ]),
    band("summary", 104, [
      component("sample-summary-line", "line", 0, 4, 730, 4, { orientation: "horizontal" }, { borderColor: "#12324a", borderWidth: 2 }),
      component("sample-total-quantity-label", "staticText", 330, 16, 230, 24, { text: "Quantidade total:" }, summaryLabelStyle),
      component("sample-total-quantity", "variableText", 560, 16, 170, 24, { expression: "$V{total_quantidade}", format: "number" }, summaryValueStyle),
      component("sample-total-value-label", "staticText", 330, 44, 230, 24, { text: "Valor total:" }, summaryLabelStyle),
      component("sample-total-value", "variableText", 560, 44, 170, 24, { expression: "$V{total_valor}", format: "money" }, summaryValueStyle),
      component("sample-average-value-label", "staticText", 330, 72, 230, 24, { text: "Média por produto:" }, summaryLabelStyle),
      component("sample-average-value", "variableText", 560, 72, 170, 24, { expression: "$V{media_valor}", format: "money" }, summaryValueStyle)
    ])
  ],
  page: {
    width: pageConfig.widthPx,
    height: pageConfig.heightPx,
    margin: pageConfig.marginTop
  },
  elements: []
};

function headerStyle(textAlign: "left" | "right"): JsonObject {
  return {
    fontWeight: "bold",
    color: "#ffffff",
    backgroundColor: "#12324a",
    borderColor: "#12324a",
    borderWidth: 1,
    textAlign,
    padding: 6
  };
}

function detailStyle(textAlign: "left" | "right"): JsonObject {
  return {
    backgroundColor: "#ffffff",
    borderColor: "#d7dee8",
    borderWidth: 1,
    textAlign,
    padding: 6
  };
}

const sqlText = `
SELECT
  p.id AS produto_id,
  p.nome AS produto,
  l.nome AS loja,
  SUM(v.quantidade)::int AS quantidade,
  ROUND(SUM(v.quantidade * v.valor_unitario), 2) AS valor_total,
  ROUND(AVG(v.valor_unitario), 2) AS valor_medio_unitario
FROM vendas v
JOIN produtos p ON p.id = v.produto_id
JOIN lojas l ON l.id = v.loja_id
WHERE v.data_venda BETWEEN :data_inicio::date AND :data_fim::date
  AND v.loja_id = :id_loja::int
GROUP BY p.id, p.nome, l.nome
ORDER BY valor_total DESC, p.nome
`.trim();

const parameters: ReportParameter[] = [
  {
    id: "sample-parameter-start-date",
    name: "data_inicio",
    label: "Data inicial",
    type: "date",
    required: true,
    defaultValue: "2026-01-01",
    sampleValue: "2026-01-01",
    placeholder: "dd/mm/aaaa",
    helpText: "Primeiro dia incluído no período."
  },
  {
    id: "sample-parameter-end-date",
    name: "data_fim",
    label: "Data final",
    type: "date",
    required: true,
    defaultValue: "2026-01-31",
    sampleValue: "2026-01-31",
    placeholder: "dd/mm/aaaa",
    helpText: "Último dia incluído no período."
  },
  {
    id: "sample-parameter-store",
    name: "id_loja",
    label: "Loja",
    type: "select",
    required: true,
    defaultValue: 1,
    sampleValue: 1,
    helpText: "Selecione a loja usada para consolidar as vendas.",
    queryOptions: {
      sql: "SELECT id, nome AS label FROM lojas ORDER BY nome",
      valueField: "id",
      labelField: "label"
    }
  }
];

const fields: ReportField[] = [
  { name: "produto_id", label: "Código", type: "integer", pgTypeId: 23, pgTypeName: "int4", visible: false, format: "number" },
  { name: "produto", label: "Produto", type: "text", pgTypeId: 1043, pgTypeName: "varchar", visible: true, format: "text" },
  { name: "loja", label: "Loja", type: "text", pgTypeId: 1043, pgTypeName: "varchar", visible: true, format: "text" },
  { name: "quantidade", label: "Quantidade", type: "integer", pgTypeId: 23, pgTypeName: "int4", visible: true, format: "number" },
  { name: "valor_total", label: "Valor total", type: "decimal", pgTypeId: 1700, pgTypeName: "numeric", visible: true, format: "money" },
  {
    name: "valor_medio_unitario",
    label: "Valor médio unitário",
    type: "decimal",
    pgTypeId: 1700,
    pgTypeName: "numeric",
    visible: true,
    format: "money"
  }
];

const variables: ReportVariable[] = [
  {
    id: "sample-variable-total-quantity",
    name: "total_quantidade",
    label: "Quantidade total",
    type: "integer",
    calculation: "sum",
    fieldName: "quantidade",
    resetType: "report",
    expression: "$F{quantidade}"
  },
  {
    id: "sample-variable-total-value",
    name: "total_valor",
    label: "Valor total",
    type: "decimal",
    calculation: "sum",
    fieldName: "valor_total",
    resetType: "report",
    expression: "$F{valor_total}"
  },
  {
    id: "sample-variable-average-value",
    name: "media_valor",
    label: "Média por produto",
    type: "decimal",
    calculation: "avg",
    fieldName: "valor_total",
    resetType: "report",
    expression: "$F{valor_total}"
  }
];

async function main() {
  const sampleHost = process.env.SAMPLE_DB_HOST ?? "127.0.0.1";
  const samplePort = Number(process.env.SAMPLE_DB_PORT ?? 55433);
  const samplePassword = process.env.SAMPLE_DB_READER_PASSWORD ?? "report_reader";

  await prisma.databaseConnection.upsert({
    where: { id: SAMPLE_CONNECTION_ID },
    create: {
      id: SAMPLE_CONNECTION_ID,
      name: "Sample DB - Vendas",
      host: sampleHost,
      port: samplePort,
      database: "sample_report",
      username: "report_reader",
      password: secrets.protectForStorage(samplePassword),
      sslMode: "disable"
    },
    update: {
      name: "Sample DB - Vendas",
      host: sampleHost,
      port: samplePort,
      database: "sample_report",
      username: "report_reader",
      password: secrets.protectForStorage(samplePassword),
      sslMode: "disable"
    }
  });

  await prisma.report.upsert({
    where: { id: SAMPLE_REPORT_ID },
    create: {
      id: SAMPLE_REPORT_ID,
      name: SAMPLE_REPORT_NAME,
      description: "Exemplo pronto com período, loja, totalizadores, designer visual e PDF.",
      connectionId: SAMPLE_CONNECTION_ID,
      isActive: true
    },
    update: {
      name: SAMPLE_REPORT_NAME,
      description: "Exemplo pronto com período, loja, totalizadores, designer visual e PDF.",
      connectionId: SAMPLE_CONNECTION_ID,
      isActive: true
    }
  });

  await prisma.reportVersion.upsert({
    where: {
      reportId_version: {
        reportId: SAMPLE_REPORT_ID,
        version: 1
      }
    },
    create: {
      id: SAMPLE_VERSION_ID,
      reportId: SAMPLE_REPORT_ID,
      version: 1,
      sqlText,
      pageConfig: pageConfig as unknown as Prisma.InputJsonValue,
      layout: layout as unknown as Prisma.InputJsonValue,
      parameters: parameters as unknown as Prisma.InputJsonValue,
      fields: fields as unknown as Prisma.InputJsonValue,
      variables: variables as unknown as Prisma.InputJsonValue,
      groups: [],
      isPublished: true
    },
    update: {
      sqlText,
      pageConfig: pageConfig as unknown as Prisma.InputJsonValue,
      layout: layout as unknown as Prisma.InputJsonValue,
      parameters: parameters as unknown as Prisma.InputJsonValue,
      fields: fields as unknown as Prisma.InputJsonValue,
      variables: variables as unknown as Prisma.InputJsonValue,
      groups: [],
      isPublished: true
    }
  });

  process.stdout.write(`Seed concluído: conexão "Sample DB - Vendas" e relatório "${SAMPLE_REPORT_NAME}".\n`);
}

main()
  .catch((error) => {
    console.error("Falha ao executar seed:", error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
