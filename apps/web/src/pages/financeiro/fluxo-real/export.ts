import { toast } from "react-toastify";
import type { Column } from "../../../components/table/SimpleTable";
import { exportToPDF, exportToXLSX } from "../../../services/tableExport";
import {
  amountLabel,
  dateBR,
  detailAmounts,
  entryAmount,
  money,
  paymentType,
  queryTime,
  storeLabel,
  summaryLabels,
  summaryKeys,
  treatment,
  views,
  type DetailAmount,
  type Entry,
  type EntryTotals,
  type View,
} from "./presentation";
import type { FluxoRealResponse } from "./types";

type ExportRow = (number | string | null)[];
type ExportData = {
  report: FluxoRealResponse;
  view: View;
  day: string;
  entries: Entry[];
  totals: EntryTotals;
  filtered: boolean;
};

export function exportFlow(format: "pdf" | "xlsx", data: ExportData) {
  const { report, view, day, entries, totals, filtered } = data;
  const { initialDate, finalDate, storeIds } = report.filters;
  const period = day || initialDate + "-" + finalDate;
  const name = views[view] + (filtered ? " (filtro)" : "");
  const notes = [
    report.stores.map((store) => store.name).join(", "),
    "Consulta em " + queryTime(report.queriedAt) + " (Brasília).",
    ...(view === "advances" ? ["Posição em " + dateBR(finalDate) + "."] : []),
    ...report.warnings,
  ].join(" ");
  const file =
    "fluxo-real-" +
    view +
    "-lojas-" +
    storeIds.join("-") +
    "-" +
    period +
    (filtered ? "-filtrado" : "");
  const title =
    "Fluxo de Caixa Real - " +
    name +
    " - " +
    (day ? dateBR(day) : dateBR(initialDate) + " a " + dateBR(finalDate));
  let labels: string[];
  let amountCount: number;
  let rows: ExportRow[];

  if (view === "summary") {
    labels = [
      "Data",
      ...summaryKeys.map((key) => summaryLabels[key]),
      "Observações",
    ];
    rows = report.daily.map((row) => [
      dateBR(row.date),
      ...summaryKeys.map((key) => row[key]),
    ]);
    rows.push([
      "Período",
      ...summaryKeys.map((key) => report.totals[key]),
      notes,
    ]);
    amountCount = summaryKeys.length;
  } else {
    const keys: DetailAmount[] =
      view === "receipts"
        ? ["vrAmount", "viaCash", "offset", "fees", "net"]
        : detailAmounts[view];
    const info =
      view === "receipts"
        ? ["Baixa", "Loja", "Documento", "Origem", "Forma", "Tratamento"]
        : [
            "Pagamento",
            "Loja",
            "Documento",
            "Fornecedor",
            "Forma",
            view === "advances" ? "Situação" : "Tipo",
          ];
    labels = [
      ...info,
      ...keys.map((key) => amountLabel(key, view)),
      "Composição",
    ];
    rows = entries.map((row) => [
      dateBR(row.date),
      storeLabel(report, row.storeId),
      row.document,
      "source" in row ? row.source : row.supplier,
      row.method,
      "source" in row
        ? treatment(row)
        : view === "advances"
          ? "Finalizado"
          : paymentType(row),
      ...keys.map((key) => entryAmount(row, key)),
      row.description,
    ]);
    rows.push([
      "Total",
      "",
      "",
      "",
      "",
      "",
      ...keys.map((key) => totals[key]),
      notes,
    ]);
    amountCount = keys.length;
  }

  const columns = labels.map<Column<ExportRow>>((header, index) => ({
    key: String(index),
    header,
    cell: (row) => row[index],
    align:
      index >= (view === "summary" ? 1 : 6) &&
      index < amountCount + (view === "summary" ? 1 : 6)
        ? "right"
        : "left",
  }));
  const mapCell = (value: unknown) => {
    if (typeof value === "number")
      return format === "pdf" ? money(value) : value / 100;
    return value == null ? null : String(value);
  };
  try {
    if (format === "pdf") {
      exportToPDF(columns, rows, {
        filename: file,
        mapCell,
        pdf: {
          title,
          orientation: "landscape",
          fontSize: view === "summary" ? 9 : 7,
          overflow: "linebreak",
        },
      });
    } else {
      exportToXLSX(columns, rows, {
        filename: file,
        sheetName: name,
        mapCell,
        widthsPx: Object.fromEntries(
          columns.map((col) => [
            col.key,
            col.header === "Composição" || col.header === "Observações"
              ? 520
              : col.align === "right"
                ? 140
                : 180,
          ]),
        ),
      });
    }
  } catch {
    toast.error(
      "Não foi possível exportar os dados. Tente novamente com um período menor.",
    );
  }
}
