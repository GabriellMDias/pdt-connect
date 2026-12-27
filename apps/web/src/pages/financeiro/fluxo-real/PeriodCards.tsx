import { useMemo, useState, type ReactNode } from "react";
import AccountBalanceOutlined from "@mui/icons-material/AccountBalanceOutlined";
import AccountBalanceWallet from "@mui/icons-material/AccountBalanceWallet";
import ArrowDownward from "@mui/icons-material/ArrowDownward";
import ArrowUpward from "@mui/icons-material/ArrowUpward";
import KeyboardArrowRight from "@mui/icons-material/KeyboardArrowRight";
import clsx from "clsx";
import WorkspaceDialog from "../../../components/modals/WorkspaceDialog";
import DefaultButton from "../../../components/inputs/DefaultButton";
import { fieldControlInteractiveClass } from "../../../components/inputs/styles";
import SimpleTable from "../../../components/table/SimpleTable";
import { useFlowTable, type FlowField } from "./useFlowTable";
import {
  pdtTableAppearance,
  tableStyles,
} from "../../../components/table/table-appearance";
import {
  brl,
  dateBR,
  money,
  openingByBank,
  storeLabel,
  type BankOpening,
  type OpenDetails,
} from "./presentation";
import type { FluxoRealResponse, OpeningAccount } from "./types";

type Props = {
  report: FluxoRealResponse;
  openDetails: OpenDetails;
  showPeriod: boolean;
  opening: boolean;
  setOpening: (open: boolean) => void;
};

export default function PeriodCards({
  report,
  openDetails,
  showPeriod,
  opening,
  setOpening,
}: Props) {
  const { totals } = report;
  const suffix = showPeriod ? " do período" : "";
  return (
    <div className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:gap-3">
      <Card
        label="Saldo inicial"
        amount={totals.initial}
        icon={<AccountBalanceOutlined fontSize="inherit" />}
        onClick={() => setOpening(true)}
      />
      <Card
        label={"Recebimentos" + suffix}
        amount={totals.receipts}
        icon={<ArrowDownward fontSize="inherit" />}
        iconColor="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
        onClick={() => openDetails("receipts")}
      />
      <Card
        label={"Pagamentos" + suffix}
        amount={totals.paid}
        icon={<ArrowUpward fontSize="inherit" />}
        iconColor="bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
        onClick={() => openDetails("payments")}
      />
      <Card
        label="Saldo final calculado"
        amount={totals.closing}
        icon={<AccountBalanceWallet fontSize="inherit" />}
        iconColor="bg-white/10"
      />
      {opening && <Accounts report={report} close={() => setOpening(false)} />}
    </div>
  );
}

function Card({
  label,
  amount,
  icon,
  iconColor,
  onClick,
}: {
  label: string;
  amount: number | null;
  icon: ReactNode;
  iconColor?: string;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={clsx(
        "grid min-w-0 content-start gap-1 rounded-xl border p-3 text-left shadow-sm xl:px-4 xl:py-3.5",
        onClick
          ? "cursor-pointer border-neutral-200 bg-white hover:border-pilar-green dark:border-neutral-700 dark:bg-neutral-900 dark:hover:border-emerald-400"
          : "border-pilar-green bg-pilar-green text-white",
      )}
    >
      <span className="flex items-center gap-2 font-semibold">
        <span
          className={clsx(
            "grid size-7 shrink-0 place-items-center rounded-lg text-lg",
            iconColor ?? "bg-neutral-100 dark:bg-neutral-800",
          )}
        >
          {icon}
        </span>
        {label}
        {onClick && (
          <KeyboardArrowRight
            className="ml-auto text-neutral-500 dark:text-neutral-300"
            fontSize="small"
          />
        )}
      </span>
      <strong
        className={clsx(
          "break-words text-[clamp(1.25rem,1.8vw,1.875rem)] font-semibold tracking-tight",
          onClick &&
            amount !== null &&
            amount < 0 &&
            "text-red-700 dark:text-red-300",
        )}
      >
        {brl(amount)}
      </strong>
    </Tag>
  );
}

function Accounts({
  report,
  close,
}: {
  report: FluxoRealResponse;
  close: () => void;
}) {
  const [detail, setDetail] = useState(false);
  type Balance = OpeningAccount | BankOpening;
  const rows = useMemo(
    () => (detail ? report.accounts : openingByBank(report.accounts)),
    [detail, report.accounts],
  );
  const fields = useMemo<FlowField<Balance>[]>(
    () => [
      {
        key: "bank",
        value: (row) => row.bank,
        header: "Banco ou caixa",
        width: detail ? 211 : 196,
      },
      {
        key: "store",
        header: detail ? "Loja" : "Contas com saldo",
        width: detail ? 150 : 208,
        value: (row) =>
          "storeId" in row
            ? storeLabel(report, row.storeId)
            : row.available + " de " + row.count,
      },
      {
        key: "date",
        header: detail ? "Data do saldo" : "Em aberto",
        width: detail ? 191 : 148,
        value: (row) => ("pending" in row ? row.pending : row.date),
        label: (row) =>
          "pending" in row
            ? String(row.pending)
            : row.date
              ? dateBR(row.date)
              : "—",
      },
      {
        key: "status",
        header: "Conciliação",
        width: 158,
        value: (row) => {
          if (row.balance === null) return "—";
          if ("pending" in row) {
            if (row.pending) return "Não finalizada";
            return row.available === row.count ? "Finalizada" : "—";
          }
          return row.finalized ? "Finalizada" : "Não finalizada";
        },
      },
      {
        key: "balance",
        header: "Saldo (R$)",
        width: 156,
        align: "right",
        value: (row) => row.balance,
        label: (row) => money(row.balance),
        cell: (row) => (
          <span
            className={clsx(
              "font-semibold",
              row.balance !== null &&
                row.balance < 0 &&
                "text-red-700 dark:text-red-300",
            )}
          >
            {money(row.balance)}
          </span>
        ),
      },
    ],
    [detail, report],
  );
  const table = useFlowTable<Balance>(rows, fields);
  const balance = table.filtered
    ? table.matching.reduce<number | null>(
        (sum, row) => (row.balance === null ? sum : (sum ?? 0) + row.balance),
        null,
      )
    : report.totals.initial;
  return (
    <WorkspaceDialog title="Composição do saldo inicial" onClose={close}>
      <div className="space-y-4 text-sm tabular-nums">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-52 flex-1">
            Último saldo disponível antes de{" "}
            {dateBR(report.filters.initialDate)}, por conta habilitada no fluxo
            de caixa do VRMaster.
          </p>
          <select
            aria-label="Agrupamento do saldo inicial"
            className={clsx(fieldControlInteractiveClass, "!w-auto")}
            value={detail ? "account" : "bank"}
            onChange={(event) => {
              table.reset();
              setDetail(event.target.value === "account");
            }}
          >
            <option value="bank">Por banco</option>
            <option value="account">Por conta e loja</option>
          </select>
        </div>
        <SimpleTable
          {...pdtTableAppearance}
          key={detail ? "account" : "bank"}
          ariaLabel="Composição do saldo inicial"
          {...table.props}
          getRowKey={(row) => ("id" in row ? row.id : row.bank)}
          headerCellClassName={
            tableStyles.headerCell + " !px-2 text-[13.5px] font-semibold"
          }
          cellBaseClassName="!px-2"
          stickyHeader
          emptyMessage={
            table.filtered
              ? "Nenhuma conta para os filtros selecionados."
              : "Nenhuma conta habilitada para as lojas selecionadas."
          }
          wrapperClassName={tableStyles.wrapper + " max-h-[45vh]"}
          footerRow={{
            sticky: true,
            cellClassName: tableStyles.footerCell + " font-semibold",
            cells: {
              bank: table.filtered ? "Total filtrado" : "Saldo inicial",
              balance: brl(balance),
            },
          }}
        />
        <div className="flex justify-end">
          <DefaultButton onClick={close}>Fechar</DefaultButton>
        </div>
      </div>
    </WorkspaceDialog>
  );
}
