import {
  amountLabel,
  dateBR,
  detailAmounts,
  entryAmount,
  money,
  paymentTypes,
  storeLabel,
  summaryKeys,
  summaryLabels,
  treatment,
  variation,
  type Entry,
  type View,
} from "./presentation";
import type { DailyFlow, FluxoRealResponse } from "./types";
import type { FlowField } from "./useFlowTable";

const summaryWidths = {
  initial: 158,
  receipts: 174,
  suppliers: 171,
  advances: 183,
  paid: 146,
  change: 205,
  closing: 147,
};

export const summaryFields: FlowField<DailyFlow>[] = [
  {
    key: "date",
    header: "Data",
    width: 152,
    value: (row) => row.date,
    label: (row) => dateBR(row.date),
  },
  ...summaryKeys.map<FlowField<DailyFlow>>((key) => ({
    key,
    header: summaryLabels[key],
    width: summaryWidths[key],
    align: "right",
    value: (row) => row[key],
    label: (row) =>
      key === "change" ? variation(row.change) : money(row[key]),
  })),
];

export function entryFields(
  report: FluxoRealResponse,
  view: View,
): FlowField<Entry>[] {
  if (view === "summary") return [];
  const receipts = view === "receipts";
  const fields: FlowField<Entry>[] = [
    {
      key: "date",
      header: receipts ? "Data de baixa" : "Data de pagamento",
      width: receipts ? 186 : 218,
      value: (row) => row.date,
      label: (row) => dateBR(row.date),
      // A shortcut can target a day with no entries. Its filter must still be visible and removable.
      options: report.daily.map(({ date }) => ({
        value: date,
        label: dateBR(date),
      })),
    },
  ];
  if (report.stores.length > 1)
    fields.push({
      key: "store",
      header: "Loja",
      width: 180,
      value: (row) => storeLabel(report, row.storeId),
    });
  fields.push(
    receipts
      ? {
          key: "source",
          header: "Origem",
          width: 167,
          value: (row) => ("source" in row ? row.source : null),
        }
      : {
          key: "type",
          header: "Tipo",
          width: 135,
          value: (row) => ("type" in row ? paymentTypes[row.type] : null),
          options: Object.values(paymentTypes).map((label) => ({
            value: label,
            label,
          })),
        },
    {
      key: "document",
      header: "Documento",
      width: 156,
      value: (row) => row.document,
    },
  );
  if (!receipts)
    fields.push({
      key: "supplier",
      header: "Fornecedor",
      width: 179,
      value: (row) => ("supplier" in row ? row.supplier : null),
    });
  fields.push({
    key: "method",
    header: "Forma",
    width: receipts ? 139 : 128,
    value: (row) => row.method,
  });
  if (receipts)
    fields.push({
      key: "treatment",
      header: "Tratamento",
      width: 202,
      value: (row) => ("source" in row ? treatment(row) : null),
    });
  const amountWidths = {
    amount: 118,
    increase: 155,
    deductions: 141,
    net: receipts ? 185 : 120,
    vrAmount: 179,
    adjustments: 135,
  };
  for (const key of detailAmounts[view])
    fields.push({
      key,
      header: amountLabel(key, view),
      width: amountWidths[key],
      align: "right",
      value: (row) => entryAmount(row, key),
      label: (row) => money(entryAmount(row, key)),
    });
  return fields;
}
