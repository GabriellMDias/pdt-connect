import type { ReactNode } from "react";
import AccountBalanceOutlined from "@mui/icons-material/AccountBalanceOutlined";
import AccountBalanceWallet from "@mui/icons-material/AccountBalanceWallet";
import ArrowDownward from "@mui/icons-material/ArrowDownward";
import ArrowUpward from "@mui/icons-material/ArrowUpward";
import KeyboardArrowRight from "@mui/icons-material/KeyboardArrowRight";
import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import CheckCircleOutline from "@mui/icons-material/CheckCircleOutline";
import clsx from "clsx";
import WorkspaceDialog from "../../../components/modals/WorkspaceDialog";
import DefaultButton from "../../../components/inputs/DefaultButton";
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
  storeLabel,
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
  const { accounts, totals } = report;
  const pending = accounts.filter(
    (item) => !item.finalized && item.balance !== null,
  ).length;
  const missing =
    accounts.some((item) => item.balance === null) ||
    report.stores.some(
      (store) => !accounts.some((item) => item.storeId === store.id),
    );
  const suffix = showPeriod ? " do período" : "";
  const note =
    totals.initial === null
      ? "Sem posição de abertura"
      : missing
        ? "Saldo parcial"
        : pending === 1
          ? "1 conta em conferência"
          : pending
            ? pending + " contas em conferência"
            : "";
  return (
    <div className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:gap-3">
      <Card
        label="Saldo inicial"
        amount={totals.initial}
        icon={<AccountBalanceOutlined fontSize="inherit" />}
        onClick={() => setOpening(true)}
      >
        {note ? (
          <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
            <WarningAmberOutlined sx={{ fontSize: 16 }} />
            {note}
          </span>
        ) : (
          <span className="text-pilar-green dark:text-emerald-300">
            Ver composição por banco
          </span>
        )}
      </Card>
      <Card
        label={"Recebimentos" + suffix}
        amount={totals.receipts}
        icon={<ArrowDownward fontSize="inherit" />}
        iconColor="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
        onClick={() => openDetails("receipts")}
      >
        Pela data de baixa
      </Card>
      <Card
        label={"Pagamentos" + suffix}
        amount={totals.paid}
        icon={<ArrowUpward fontSize="inherit" />}
        iconColor="bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
        onClick={() => openDetails("payments")}
      >
        Inclui {brl(totals.advances)} em adiantamentos
      </Card>
      <Card
        label="Saldo final calculado"
        amount={totals.closing}
        icon={<AccountBalanceWallet fontSize="inherit" />}
        iconColor="bg-white/10"
      >
        Variação de {totals.change > 0 ? "+" : ""}
        {brl(totals.change)}
      </Card>
      {opening && (
        <Accounts
          report={report}
          pending={pending}
          missing={missing}
          close={() => setOpening(false)}
        />
      )}
    </div>
  );
}

function Card({
  label,
  amount,
  icon,
  iconColor,
  onClick,
  children,
}: {
  label: string;
  amount: number | null;
  icon: ReactNode;
  iconColor?: string;
  onClick?: () => void;
  children: ReactNode;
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
      <span
        className={clsx(
          "text-[13px]",
          onClick
            ? "text-neutral-600 dark:text-neutral-300"
            : "text-emerald-50",
        )}
      >
        {children}
      </span>
    </Tag>
  );
}

function Accounts({
  report,
  pending,
  missing,
  close,
}: {
  report: FluxoRealResponse;
  pending: number;
  missing: boolean;
  close: () => void;
}) {
  const cols: Column<OpeningAccount>[] = [
    {
      key: "bank",
      field: "bank",
      header: "Banco ou caixa",
      width: 216,
      expandOnDblClick: true,
    },
    {
      key: "store",
      header: "Loja",
      width: 128,
      cell: (row) => storeLabel(report, row.storeId),
      expandOnDblClick: true,
    },
    {
      key: "date",
      header: "Data do saldo",
      width: 134,
      cell: (row) => (row.date ? dateBR(row.date) : "—"),
    },
    {
      key: "status",
      header: "Conciliação",
      width: 182,
      cell: (row) => {
        const ok = row.finalized && row.balance !== null;
        return (
          <span
            className={clsx(
              "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
              ok
                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                : "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
            )}
          >
            {ok ? (
              <CheckCircleOutline sx={{ fontSize: 15 }} />
            ) : (
              <WarningAmberOutlined sx={{ fontSize: 15 }} />
            )}
            {row.balance === null
              ? "Sem posição"
              : ok
                ? "Finalizada"
                : "Não finalizada"}
          </span>
        );
      },
    },
    {
      key: "balance",
      header: "Saldo (R$)",
      width: 162,
      align: "right",
      thClassName: "[&>div]:justify-end",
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
  ];
  return (
    <WorkspaceDialog title="Composição do saldo inicial" onClose={close}>
      <div className="space-y-4 text-sm tabular-nums">
        <p>
          Último saldo disponível antes de {dateBR(report.filters.initialDate)},
          por conta habilitada no fluxo de caixa do VRMaster.
        </p>
        <SimpleTable
          {...pdtTableAppearance}
          columns={cols}
          data={report.accounts}
          getRowKey={(row) => row.id}
          stickyHeader
          emptyMessage="Nenhuma conta habilitada para as lojas selecionadas."
          wrapperClassName={tableStyles.wrapper + " max-h-[45vh]"}
          tableClassName={tableStyles.table + " !w-full"}
          footerRow={{
            sticky: true,
            cellClassName: tableStyles.footerCell + " font-semibold",
            cells: {
              bank: "Saldo inicial",
              balance: brl(report.totals.initial),
            },
          }}
        />
        {(pending > 0 || missing || report.totals.initial === null) && (
          <div className="flex gap-2 rounded-lg bg-amber-50 p-3 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            <WarningAmberOutlined fontSize="small" />
            <div>
              {report.totals.initial === null ? (
                <p>Sem saldo de abertura, o fechamento fica indisponível.</p>
              ) : (
                missing && (
                  <p>
                    Saldo parcial. Lojas e contas sem posição anterior foram
                    excluídas da soma.
                  </p>
                )
              )}
              {pending > 0 && (
                <p>
                  Saldo provisório. Há conciliações em aberto. Consulte
                  novamente após a finalização.
                </p>
              )}
            </div>
          </div>
        )}
        <div className="flex justify-end">
          <DefaultButton onClick={close}>Fechar</DefaultButton>
        </div>
      </div>
    </WorkspaceDialog>
  );
}
