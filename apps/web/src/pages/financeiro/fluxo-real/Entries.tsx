import { useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import ExpandMore from "@mui/icons-material/ExpandMore";
import Search from "@mui/icons-material/Search";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import clsx from "clsx";
import { fieldControlBaseClass } from "../../../components/inputs/styles";
import {
  tableRowAppearance,
  tableStyles,
} from "../../../components/table/table-appearance";
import {
  amountLabel,
  brl,
  dateBR,
  detailAmounts,
  entryAmount,
  money,
  paymentType,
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
  rows: Entry[];
  totals: EntryTotals;
  view: DetailView;
  select: (view: DetailView) => void;
  search: string;
  setSearch: (value: string) => void;
};

const tabs: DetailView[] = ["payments", "advances", "receipts"];
const positive = "text-emerald-700 dark:text-emerald-300";
const negative = "text-red-700 dark:text-red-300";

export default function Entries({
  report,
  rows,
  totals,
  view,
  select,
  search,
  setSearch,
}: Props) {
  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-4">
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label="Tipo de lançamento"
        >
          {tabs.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === view}
              onClick={() => select(key)}
              className={clsx(
                "cursor-pointer rounded-lg px-3 py-2 font-medium",
                key === view
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                  : "text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800",
              )}
            >
              {views[key]}
            </button>
          ))}
        </div>
        <label className="relative w-full sm:w-72">
          <Search
            className="absolute top-1/2 left-3 -translate-y-1/2 text-neutral-500"
            fontSize="small"
          />
          <input
            type="search"
            aria-label="Buscar lançamentos"
            value={search}
            className={clsx(fieldControlBaseClass, "!pl-10")}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={
              view === "receipts"
                ? "Documento ou origem"
                : "Documento ou fornecedor"
            }
          />
        </label>
      </div>
      {rows.length ? (
        <>
          <Calculation
            view={view}
            totals={totals}
            end={dateBR(report.filters.finalDate)}
            filtered={!!search.trim()}
          />
          <EntryTable
            key={search}
            view={view}
            totals={totals}
            rows={rows}
            report={report}
          />
        </>
      ) : (
        <p
          role="status"
          className="p-8 text-center text-neutral-600 dark:text-neutral-300"
        >
          Nenhum lançamento para os filtros selecionados.
        </p>
      )}
    </>
  );
}

function Calculation({
  view,
  totals: t,
  end,
  filtered,
}: {
  view: DetailView;
  totals: EntryTotals;
  end: string;
  filtered: boolean;
}) {
  const term = (label: string, value: number, op?: string, color?: string) => (
    <>
      {op && (
        <span
          aria-hidden="true"
          className="hidden text-lg text-neutral-500 lg:block dark:text-neutral-300"
        >
          {op}
        </span>
      )}
      <div className="flex flex-1 items-center justify-between gap-1 text-right lg:flex-col lg:text-center">
        <span className="text-left text-[13px] text-neutral-600 lg:text-center dark:text-neutral-300">
          {label}
        </span>
        <strong
          className={clsx("font-semibold lg:text-base xl:text-lg", color)}
        >
          {brl(value)}
        </strong>
      </div>
    </>
  );
  return (
    <div className="mx-4 mb-4 flex shrink-0 flex-col gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-3 lg:flex-row lg:items-center dark:border-neutral-700 dark:bg-neutral-800/70">
      {filtered && (
        <span
          role="status"
          className="text-xs font-semibold text-amber-800 dark:text-amber-200"
        >
          Total filtrado
        </span>
      )}
      {view === "receipts" ? (
        <>
          {term("Líquido no VR", t.vrAmount)}
          {term("Via caixa", t.viaCash, "−")}
          {term("Compensações", t.offset, "−")}
          {term("Taxas", t.fees, "−")}
          {term("Recebimentos", t.net, "=", positive)}
        </>
      ) : view === "advances" ? (
        <>
          {term("Saída na data de pagamento", t.net, undefined, negative)}
          {term("Compensado até " + end, t.applied)}
          {term("Inutilizado até " + end, t.unused)}
          {term("Restante em " + end, t.remaining)}
        </>
      ) : (
        <>
          {term("Parcelas e acréscimos", t.amount - t.advances + t.increase)}
          {term("Deduções e abatimentos", t.deductions, "−")}
          {term("Fornecedores", t.suppliers, "=")}
          {term("Adiantamentos pagos", t.advances, "+")}
          {term("Total pago", t.net, "=", negative)}
        </>
      )}
    </div>
  );
}

function badge(text: string, tone: "success" | "warning" | "payment") {
  return (
    <span
      className={clsx(
        "inline-block max-w-full truncate rounded-md px-2 py-0.5 align-middle text-[12.5px] font-medium",
        tone === "success"
          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
          : tone === "warning"
            ? "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
            : "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200",
      )}
    >
      {text}
    </span>
  );
}

function EntryTable({
  report,
  rows,
  view,
  totals,
}: Pick<Props, "report" | "rows" | "view" | "totals">) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  // Each expandable record has a separate tbody so the virtualizer measures both rows together.
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLTableSectionElement>({
    count: rows.length,
    getScrollElement: () => scroll.current,
    estimateSize: () => 40,
    overscan: 6,
    scrollMargin: 40,
  });
  const items = virtualizer.getVirtualItems();
  const top = items.length ? items[0].start - 40 : 0;
  const bottom = items.length
    ? virtualizer.getTotalSize() - (items.at(-1)!.end - 40)
    : 0;
  const multi = report.stores.length > 1;
  const headers = [
    view === "receipts" ? "Data de baixa" : "Data de pagamento",
    ...(multi ? ["Loja"] : []),
    ...(view === "receipts"
      ? ["Origem", "Documento", "Forma de recebimento", "Tratamento"]
      : view === "advances"
        ? ["Documento", "Fornecedor", "Forma", "Situação"]
        : ["Tipo", "Documento", "Fornecedor", "Forma"]),
  ];
  const amounts = detailAmounts[view];
  const colCount = headers.length + amounts.length + 1;
  const spacer = (height: number) =>
    height > 0 && (
      <tbody aria-hidden="true">
        <tr>
          <td colSpan={colCount} style={{ height }} />
        </tr>
      </tbody>
    );

  return (
    <div
      ref={scroll}
      className={clsx(
        tableStyles.wrapper,
        "[contain:size] !min-h-60 lg:!min-h-48 rounded-b-xl border-x-0 border-b-0",
      )}
    >
      <table
        aria-label={views[view]}
        className={clsx(
          tableStyles.table,
          "w-full table-fixed text-left [&_th]:px-3 [&_td]:px-3 [&_th]:font-semibold [&_th]:whitespace-nowrap",
        )}
      >
        <colgroup>
          {headers.map((label) => (
            <col
              key={label}
              style={{
                width:
                  label === "Fornecedor" || label === "Forma de recebimento"
                    ? 175
                    : label === "Data de pagamento"
                      ? 169
                      : label === "Documento" || label === "Forma"
                        ? 115
                        : 139,
              }}
            />
          ))}
          {amounts.map((key) => (
            <col
              key={key}
              style={{
                width: key === "amount" && view === "advances" ? 149 : 122,
              }}
            />
          ))}
          <col style={{ width: 44 }} />
        </colgroup>
        <thead
          className={clsx(
            tableStyles.header,
            "sticky top-0 z-20 text-[13.5px]",
          )}
        >
          <tr className={clsx(tableStyles.headerCell, "h-10")}>
            {headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
            {amounts.map((key) => (
              <th key={key} scope="col" className="text-right">
                {amountLabel(key, view)}
              </th>
            ))}
            <th scope="col">
              <span className="sr-only">Detalhes</span>
            </th>
          </tr>
        </thead>
        {spacer(top)}
        {items.map((item) => {
          const row = rows[item.index];
          const open = row.id === expanded;
          const toggle = () => setExpanded(open ? null : row.id);
          const store = storeLabel(report, row.storeId);
          const date = dateBR(row.date);
          const receipt = "source" in row;
          const title = receipt
            ? "Composição da entrada"
            : row.type === "advance"
              ? "Adiantamento a fornecedor"
              : "Composição do pagamento";
          return (
            <tbody
              key={row.id}
              ref={virtualizer.measureElement}
              data-index={item.index}
            >
              <tr
                className={clsx(
                  tableStyles.row,
                  "h-10 cursor-pointer [&_td]:truncate",
                  open
                    ? "bg-emerald-50 dark:bg-emerald-950"
                    : tableRowAppearance(row, item.index),
                )}
                onClick={toggle}
              >
                <td>{date}</td>
                {multi && <td title={store}>{store}</td>}
                {receipt ? (
                  <>
                    <td title={row.source}>{row.source}</td>
                    <td className="font-semibold" title={row.document}>
                      {row.document}
                    </td>
                    <td title={row.method}>{row.method}</td>
                    <td title={treatment(row)}>
                      {badge(
                        treatment(row),
                        row.review || row.offset || row.viaCash
                          ? "warning"
                          : "success",
                      )}
                    </td>
                  </>
                ) : (
                  <>
                    {view === "payments" && (
                      <td>
                        {badge(
                          paymentType(row),
                          row.type === "advance" ? "warning" : "payment",
                        )}
                      </td>
                    )}
                    <td className="font-semibold" title={row.document}>
                      {row.document}
                    </td>
                    <td title={row.supplier}>{row.supplier}</td>
                    <td title={row.method}>{row.method}</td>
                    {view === "advances" && (
                      <td>{badge("Finalizado", "success")}</td>
                    )}
                  </>
                )}
                {amounts.map((key) => {
                  const amount = entryAmount(row, key);
                  return (
                    <td
                      key={key}
                      className={clsx(
                        "text-right",
                        (key === "net" ||
                          (key === "amount" && view === "advances")) &&
                          "font-semibold",
                        amount < 0
                          ? negative
                          : receipt && amount && key === "net" && positive,
                      )}
                      title={brl(amount)}
                    >
                      {money(amount)}
                    </td>
                  );
                })}
                <td>
                  <button
                    type="button"
                    className="cursor-pointer"
                    aria-expanded={open}
                    aria-label={"Detalhar " + row.document + " de " + date}
                  >
                    <ExpandMore
                      fontSize="small"
                      className={open ? "rotate-180" : ""}
                    />
                  </button>
                </td>
              </tr>
              {open && (
                <tr
                  className={clsx(
                    tableStyles.row,
                    "bg-neutral-50 dark:bg-neutral-800",
                  )}
                >
                  <td colSpan={colCount} className="py-3">
                    <div className="sticky left-3 max-w-[calc(100vw-9rem)] space-y-1 break-words">
                      <div
                        className={clsx(
                          "flex items-center gap-2 font-semibold",
                          positive,
                        )}
                      >
                        <ReceiptLongOutlined fontSize="small" />
                        {title}
                      </div>
                      <p>
                        {store} · {row.document} ·{" "}
                        {receipt ? row.source : row.supplier} · {row.method}
                      </p>
                      <p>{row.description}</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
        {spacer(bottom)}
        <tfoot className={clsx(tableStyles.footerCell, "sticky bottom-0 z-10")}>
          <tr className="h-11 border-t border-neutral-200 font-semibold dark:border-neutral-700">
            <td colSpan={headers.length}>
              Total · {rows.length}{" "}
              {rows.length === 1 ? "lançamento" : "lançamentos"}
            </td>
            {amounts.map((key) => (
              <td
                key={key}
                className={clsx(
                  "text-right",
                  key === "net" && view === "receipts" && positive,
                )}
              >
                {money(totals[key])}
              </td>
            ))}
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
