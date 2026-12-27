import { useId } from "react";
import KeyboardArrowRight from "@mui/icons-material/KeyboardArrowRight";
import clsx from "clsx";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import {
  pdtTableAppearance,
  tableStyles,
} from "../../../components/table/table-appearance";
import {
  brl,
  dateBR,
  money,
  summaryLinks,
  views,
  summaryKeys,
  summaryLabels,
  variation,
  weekdayBR,
  type OpenDetails,
  type SummaryKey,
} from "./presentation";
import type { FlowTable } from "./useFlowTable";
import type { DailyFlow, FluxoRealResponse, FlowTotals } from "./types";

type Props = {
  table: FlowTable<DailyFlow>;
  totals: FlowTotals;
  report: FluxoRealResponse;
  showChart: boolean;
  openDetails: OpenDetails;
  openAccounts: () => void;
};

const positive = "text-emerald-700 dark:text-emerald-300";
const negative = "text-red-700 dark:text-red-300";

function SummaryValue({
  name,
  totals,
}: {
  name: SummaryKey;
  totals: FlowTotals;
}) {
  const value = totals[name];
  return (
    <span
      className={clsx(
        (name === "closing" || name === "change" || name === "paid") &&
          "font-semibold",
        value !== null && value < 0
          ? negative
          : (name === "receipts" || name === "change") && positive,
      )}
    >
      {name === "change" ? variation(totals.change) : money(value)}
    </span>
  );
}

export default function Summary({
  table,
  totals,
  report,
  showChart,
  openDetails,
  openAccounts,
}: Props) {
  function openDay(row: DailyFlow) {
    openDetails(!row.paid && row.receipts ? "receipts" : "payments", row.date);
  }
  const columns: Column<DailyFlow>[] = [
    {
      ...table.props.columns[0],
      cell: (row) => (
        <span className="inline-flex gap-2 font-semibold">
          {dateBR(row.date)}
          <span className="text-[13px] font-normal text-neutral-500 dark:text-neutral-300">
            {weekdayBR(row.date)}
          </span>
        </span>
      ),
    },
    ...summaryKeys.map<Column<DailyFlow>>((name, index) => ({
      ...table.props.columns[index + 1],
      expandOnDblClick: !summaryLinks[name],
      cell: (row) => {
        const link = summaryLinks[name];
        const content = <SummaryValue name={name} totals={row} />;
        return link ? (
          <button
            type="button"
            className="cursor-pointer hover:underline"
            aria-label={
              summaryLabels[name] +
              " em " +
              dateBR(row.date) +
              ", " +
              brl(row[name])
            }
            onClick={(e) => {
              e.stopPropagation();
              openDetails(link.view, row.date, link.paymentType);
            }}
          >
            {content}
          </button>
        ) : (
          content
        );
      },
    })),
    {
      key: "open",
      header: "",
      width: 40,
      thClassName: "!px-0",
      tdClassName: "!px-0",
      cell: (row) => (
        <button
          className="cursor-pointer text-neutral-500 dark:text-neutral-300"
          aria-label={"Ver lançamentos de " + dateBR(row.date)}
          onClick={(e) => {
            e.stopPropagation();
            openDay(row);
          }}
        >
          <KeyboardArrowRight fontSize="small" />
        </button>
      ),
    },
  ];

  return (
    <>
      {showChart && (
        <BalanceChart
          report={report}
          openDay={openDay}
          openAccounts={openAccounts}
        />
      )}
      <SimpleTable
        {...pdtTableAppearance}
        {...table.props}
        ariaLabel={views.summary}
        emptyMessage="Nenhum dia para os filtros selecionados."
        getRowKey={(row) => row.date}
        columns={columns}
        stickyHeader
        onRowClick={openDay}
        rowBaseClassName={tableStyles.row + " h-10 cursor-pointer"}
        headerCellClassName={
          tableStyles.headerCell + " !px-2 h-10 text-[13.5px] font-semibold"
        }
        cellBaseClassName="!px-2"
        wrapperClassName={
          tableStyles.wrapper +
          " [contain:size] !min-h-56 lg:!min-h-44 rounded-t-none border-x-0 border-b-0"
        }
        footerRow={{
          sticky: true,
          cellClassName:
            tableStyles.footerCell +
            " !font-semibold h-11 border-t border-neutral-200 dark:border-neutral-700",
          cells: {
            date: table.filtered ? "Total filtrado" : "Período",
            ...Object.fromEntries(
              summaryKeys.map((key) => [
                key,
                <SummaryValue name={key} totals={totals} />,
              ]),
            ),
          },
        }}
      />
    </>
  );
}

function BalanceChart({
  report,
  openDay,
  openAccounts,
}: {
  report: FluxoRealResponse;
  openDay: (row: DailyFlow) => void;
  openAccounts: () => void;
}) {
  const gradient = useId();
  const points = [
    report.totals.initial,
    ...report.daily.map((row) => row.closing),
  ];
  const values = points.filter((value) => value !== null);
  if (values.length !== points.length) return null;

  const min = Math.min(...values),
    max = Math.max(...values);
  const inset = values.length < 5 ? 15 : values.length < 8 ? 9 : 6;
  const x = (i: number) =>
    inset + (i * (100 - 2 * inset)) / (values.length - 1);
  const y = (value: number) =>
    min === max ? 48 : 23 + (51 * (max - value)) / (max - min);
  const path = values
    .map((value, i) => (i ? "L" : "M") + x(i) + " " + y(value))
    .join(" ");
  const spacing = Math.ceil(values.length / 9);
  return (
    <div className="shrink-0 px-4 pt-3 pb-2">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
        <h2 className="font-semibold">Evolução do saldo</h2>
        <span className="text-[13px] text-neutral-600 dark:text-neutral-300">
          Selecione um dia para ver os lançamentos
        </span>
      </div>
      <div className="overflow-x-auto">
        <div
          className="relative h-[122px]"
          style={{
            minWidth: Math.max(
              364,
              Math.min(9, values.length) * 128,
              values.length * 30,
            ),
          }}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="h-full w-full text-emerald-800 dark:text-emerald-300"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#059868" stopOpacity=".18" />
                <stop offset="100%" stopColor="#059868" stopOpacity=".01" />
              </linearGradient>
            </defs>
            {[23, 49, 75].map((level) => (
              <path
                key={level}
                d={"M0 " + level + " H100"}
                stroke="currentColor"
                strokeOpacity=".12"
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path
              d={path + " L" + (100 - inset) + " 81 L" + inset + " 81 Z"}
              fill={"url(#" + gradient + ")"}
            />
            <path
              d={path}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {values.map((value, i) => {
            const row = report.daily[i - 1];
            const last = i === values.length - 1;
            const label =
              last || (i % spacing === 0 && values.length - 1 - i >= spacing);
            const text = row ? dateBR(row.date) : "Abertura";
            return (
              <button
                key={text}
                type="button"
                onClick={() => (row ? openDay(row) : openAccounts())}
                aria-label={text + ", " + brl(value)}
                className="group absolute inset-y-0 -translate-x-1/2 cursor-pointer text-xs hover:z-10 focus-visible:z-10"
                style={{
                  left: x(i) + "%",
                  width: Math.min(11, 88 / (values.length - 1)) + "%",
                }}
              >
                <span
                  className={clsx(
                    "absolute left-1/2 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded bg-white px-1 font-semibold group-hover:bg-emerald-50 group-focus-visible:bg-emerald-50 dark:bg-neutral-900 dark:group-hover:bg-emerald-950 dark:group-focus-visible:bg-emerald-950",
                    last &&
                      "!bg-emerald-50 text-emerald-800 dark:!bg-emerald-950 dark:text-emerald-200",
                    !label &&
                      "hidden group-hover:block group-focus-visible:block",
                  )}
                  style={{ top: "calc(" + y(value) + "% - 8px)" }}
                >
                  {money(value)}
                </span>
                <span
                  className={clsx(
                    "absolute left-1/2 size-2.5 -translate-1/2 rounded-full border-2 border-emerald-800 ring-2 ring-white group-hover:bg-emerald-800 dark:border-emerald-300 dark:ring-neutral-900 dark:group-hover:bg-emerald-300",
                    last
                      ? "bg-emerald-800 dark:bg-emerald-300"
                      : "bg-white dark:bg-neutral-900",
                  )}
                  style={{ top: y(value) + "%" }}
                />
                <span
                  className={clsx(
                    "absolute bottom-0 left-1/2 -translate-x-1/2 bg-white text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300",
                    !label &&
                      "hidden group-hover:block group-focus-visible:block",
                  )}
                >
                  {row ? text.slice(0, 5) : text}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
