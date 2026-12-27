import { useState } from "react";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import type { FlowTable } from "./useFlowTable";
import ExpandMore from "@mui/icons-material/ExpandMore";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import clsx from "clsx";
import {
  pdtTableAppearance,
  tableRowAppearance,
  tableStyles,
} from "../../../components/table/table-appearance";
import {
  entryDescription,
  brl,
  dateBR,
  detailAmounts,
  entryAmount,
  type DetailAmount,
  money,
  paymentTypes,
  storeLabel,
  treatment,
  views,
  type DetailView,
  type Entry,
  type EntryTotals,
} from "./presentation";
import type { FluxoRealResponse } from "./types";

type Props = {
  report: FluxoRealResponse;
  table: FlowTable<Entry>;
  totals: EntryTotals;
  view: DetailView;
};

const positive = "text-emerald-700 dark:text-emerald-300";
const negative = "text-red-700 dark:text-red-300";

function badge(text: string, tone: "success" | "neutral" | "payment") {
  return (
    <span
      className={clsx(
        "inline-block max-w-full truncate rounded-md px-2 py-0.5 align-middle text-[12.5px] font-medium",
        tone === "success"
          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
          : tone === "neutral"
            ? "bg-neutral-100 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-200"
            : "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200",
      )}
    >
      {text}
    </span>
  );
}

export default function Entries({ report, table, view, totals }: Props) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const count = table.props.data.length;
  const columns = table.props.columns.map<Column<Entry>>((column) => {
    if (column.key === "document")
      return { ...column, tdClassName: "font-semibold" };
    if (column.key === "type")
      return {
        ...column,
        cell: (row) =>
          "type" in row &&
          badge(
            paymentTypes[row.type],
            row.type === "advance" ? "neutral" : "payment",
          ),
      };
    if (column.key === "treatment")
      return {
        ...column,
        cell: (row) =>
          "source" in row &&
          badge(
            treatment(row),
            row.offset || row.viaCash || row.review ? "neutral" : "success",
          ),
      };
    const amount = detailAmounts[view].find((key) => key === column.key);
    if (!amount) return column;
    return { ...column, cell: (row) => <Amount row={row} name={amount} /> };
  });
  columns.push({
    key: "details",
    header: <span className="sr-only">Detalhes</span>,
    width: 40,
    thClassName: "!px-0",
    tdClassName: "!px-0",
    cell: (row) => (
      <button
        type="button"
        className="cursor-pointer"
        aria-expanded={expanded === row.id}
        aria-label={"Detalhar " + row.document + " de " + dateBR(row.date)}
      >
        <ExpandMore
          fontSize="small"
          className={expanded === row.id ? "rotate-180" : ""}
        />
      </button>
    ),
  });

  return (
    <SimpleTable<Entry>
      {...pdtTableAppearance}
      {...table.props}
      columns={columns}
      ariaLabel={views[view]}
      emptyMessage="Nenhum lançamento para os filtros selecionados."
      stickyHeader
      getRowKey={(row) => row.id}
      onRowClick={(row) =>
        setExpanded((current) => (current === row.id ? null : row.id))
      }
      virtualizeLocalRows={{ measureRows: true, estimateSize: 40, overscan: 6 }}
      rowDetail={(row) =>
        expanded === row.id ? <EntryDetails row={row} report={report} /> : null
      }
      rowBaseClassName={tableStyles.row + " h-10 cursor-pointer"}
      rowClassName={(row, index) =>
        expanded === row.id
          ? "bg-emerald-50 dark:bg-emerald-950"
          : tableRowAppearance(row, index)
      }
      headerCellClassName={
        tableStyles.headerCell + " !px-2 h-10 text-[13.5px] font-semibold"
      }
      cellBaseClassName="!px-2"
      wrapperClassName={
        tableStyles.wrapper +
        " [contain:size] !min-h-60 lg:!min-h-48 rounded-b-xl border-0"
      }
      footerRow={{
        sticky: true,
        cellClassName:
          tableStyles.footerCell +
          " !font-semibold h-11 border-t border-neutral-200 dark:border-neutral-700",
        cells: {
          date: count + (count === 1 ? " lançamento" : " lançamentos"),
          ...Object.fromEntries(
            detailAmounts[view].map((key) => [
              key,
              <span
                className={
                  key === "net" && view === "receipts" ? positive : undefined
                }
              >
                {money(totals[key])}
              </span>,
            ]),
          ),
        },
      }}
    />
  );
}

function Amount({ row, name }: { row: Entry; name: DetailAmount }) {
  const amount = entryAmount(row, name);
  return (
    <span
      title={brl(amount)}
      className={clsx(
        name === "net" && "font-semibold",
        amount < 0
          ? negative
          : "source" in row && amount > 0 && name === "net" && positive,
      )}
    >
      {money(amount)}
    </span>
  );
}

function EntryDetails({
  row,
  report,
}: {
  row: Entry;
  report: FluxoRealResponse;
}) {
  const store = storeLabel(report, row.storeId);
  const receipt = "source" in row;
  const description = entryDescription(row);
  const title = receipt
    ? "Composição da entrada"
    : row.type === "advance"
      ? "Adiantamento a fornecedor"
      : "Composição do pagamento";
  return (
    <div className="bg-neutral-50 p-3 dark:bg-neutral-800">
      <div className="sticky left-3 max-w-[calc(100vw-9rem)] space-y-1 break-words">
        <div
          className={clsx("flex items-center gap-2 font-semibold", positive)}
        >
          <ReceiptLongOutlined fontSize="small" />
          {title}
        </div>
        <p>
          {store} · {row.document} · {receipt ? row.source : row.supplier} ·{" "}
          {row.method}
        </p>
        {description && <p>{description}</p>}
        {receipt ? (
          <p className="flex flex-wrap gap-x-4">
            <span>Via caixa {brl(row.viaCash)}</span>
            <span>Compensações {brl(row.offset)}</span>
            <span>Taxas {brl(row.fees)}</span>
          </p>
        ) : (
          row.type === "advance" && (
            <p className="flex flex-wrap gap-x-4">
              <span>Compensado {brl(row.applied)}</span>
              <span>Inutilizado {brl(row.unused)}</span>
              <span>
                Restante em {dateBR(report.filters.finalDate)}{" "}
                {brl(row.remaining)}
              </span>
            </p>
          )
        )}
      </div>
    </div>
  );
}
