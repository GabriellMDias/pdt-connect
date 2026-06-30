import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "react-toastify";
import InfoHint from "../../../components/InfoHint";
import Layout from "../../../components/Layout";
import DateRange from "../../../components/inputs/DateRange";
import DefaultButton from "../../../components/inputs/DefaultButton";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import ContentLoader from "../../../components/loading/ContentLoader";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import { useFluxoMensal } from "./hooks/useFluxoMensal";
import type {
  FluxoMensalDailySummary,
  FluxoMensalDetailRow,
  FluxoMensalResponse,
} from "./types";

const PERMISSION_CODE = "fluxo-mensal:consultar";

type ActiveTab = "resumo" | "base";
type DetailTableRow = FluxoMensalDetailRow & { rowIndex: number };

function detailRowSurfaceClass(row: FluxoMensalDetailRow, index: number) {
  if (row.isGroup) {
    return "bg-blue-50 hover:bg-blue-100 dark:bg-neutral-800 dark:hover:bg-neutral-700";
  }

  return index % 2 === 0
    ? "bg-white hover:bg-neutral-200 dark:bg-pilar-default-bg2-dark dark:hover:bg-neutral-800"
    : "bg-neutral-100 hover:bg-neutral-200 dark:bg-pilar-default-bg-dark dark:hover:bg-neutral-800";
}

function stickyDescriptionSurfaceClass(
  row: FluxoMensalDetailRow,
  index: number,
) {
  if (row.isGroup) {
    return "bg-blue-50 group-hover:bg-blue-100 dark:bg-neutral-800 dark:group-hover:bg-neutral-700";
  }

  return index % 2 === 0
    ? "bg-white group-hover:bg-neutral-200 dark:bg-pilar-default-bg2-dark dark:group-hover:bg-neutral-800"
    : "bg-neutral-100 group-hover:bg-neutral-200 dark:bg-pilar-default-bg-dark dark:group-hover:bg-neutral-800";
}

function todayIsoSaoPaulo() {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const day = parts.find((part) => part.type === "day")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const year = parts.find((part) => part.type === "year")?.value ?? "";

  return `${year}-${month}-${day}`;
}

function formatCurrency(value: unknown) {
  const numberValue = Number(value ?? 0);
  const safeValue = Number.isFinite(numberValue) ? numberValue : 0;

  return safeValue.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function normalizeMoney(value: unknown) {
  const numberValue = Number(value ?? 0);
  return Number.isFinite(numberValue) ? numberValue : 0;
}

function CurrencyText({
  value,
  strong = false,
}: {
  value: unknown;
  strong?: boolean;
}) {
  const numberValue = normalizeMoney(value);
  const negative = numberValue < 0;

  return (
    <span
      className={`tabular-nums ${strong ? "font-semibold" : ""} ${
        negative
          ? "text-red-700 dark:text-red-300"
          : "text-neutral-800 dark:text-neutral-100"
      }`}
    >
      {formatCurrency(numberValue)}
    </span>
  );
}

function buildExportFilename(
  storeIds: string[],
  initialDate: string,
  finalDate: string,
) {
  const storePart =
    storeIds.length === 0
      ? "sem-loja"
      : storeIds.length <= 3
        ? `lojas-${storeIds.join("-")}`
        : `${storeIds.length}-lojas`;
  const periodPart =
    initialDate && finalDate ? `${initialDate}-${finalDate}` : "sem-periodo";

  return `fluxo-mensal-${storePart}-${periodPart}`;
}

export default function FluxoMensalPage() {
  const { token } = useAuth();
  const { fetchFluxoMensal } = useFluxoMensal(token);

  const [storeIds, setStoreIds] = useState<string[]>([]);
  const [initialDate, setInitialDate] = useState(todayIsoSaoPaulo);
  const [finalDate, setFinalDate] = useState("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("resumo");
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [basePreparing, setBasePreparing] = useState(false);
  const [report, setReport] = useState<FluxoMensalResponse | null>(null);

  const exportFilename = useMemo(
    () => buildExportFilename(storeIds, initialDate, finalDate),
    [finalDate, initialDate, storeIds],
  );

  useEffect(() => {
    if (activeTab !== "base" || !basePreparing) {
      return;
    }

    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        setBasePreparing(false);
      });
    });

    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame) {
        window.cancelAnimationFrame(secondFrame);
      }
    };
  }, [activeTab, basePreparing]);

  const summaryColumns = useMemo<Column<FluxoMensalDailySummary>[]>(
    () => [
      {
        key: "date",
        header: "Data",
        width: 160,
        cell: (row) => row.label,
        sortAccessor: (row) => row.date,
        sortable: true,
        resizable: true,
      },
      {
        key: "credit",
        header: "Crédito",
        align: "right",
        width: 160,
        cell: (row) => <CurrencyText value={row.credit} />,
        sortAccessor: (row) => row.credit,
        sortable: true,
        resizable: true,
      },
      {
        key: "forecastCredit",
        header: "Previsão Crédito",
        align: "right",
        width: 190,
        cell: (row) => <CurrencyText value={row.forecastCredit} />,
        sortAccessor: (row) => row.forecastCredit,
        sortable: true,
        resizable: true,
      },
      {
        key: "debit",
        header: "Débito",
        align: "right",
        width: 160,
        cell: (row) => <CurrencyText value={row.debit} />,
        sortAccessor: (row) => row.debit,
        sortable: true,
        resizable: true,
      },
      {
        key: "operationalBalance",
        header: "Saldo Operacional",
        align: "right",
        width: 190,
        cell: (row) => <CurrencyText value={row.operationalBalance} />,
        sortAccessor: (row) => row.operationalBalance,
        sortable: true,
        resizable: true,
      },
      {
        key: "accumulatedBalance",
        header: "Saldo Acumulado",
        align: "right",
        width: 190,
        cell: (row) => <CurrencyText value={row.accumulatedBalance} />,
        sortAccessor: (row) => row.accumulatedBalance,
        sortable: true,
        resizable: true,
      },
    ],
    [],
  );

  const detailRows = useMemo<DetailTableRow[]>(
    () =>
      report?.detailRows.map((row, rowIndex) => ({
        ...row,
        rowIndex,
      })) ?? [],
    [report],
  );

  const detailColumns = useMemo<Column<DetailTableRow>[]>(() => {
    const dateColumns =
      report?.dates.map<Column<DetailTableRow>>((date) => ({
        key: date.iso,
        header: date.label,
        align: "right",
        width: 150,
        cell: (row) => (
          <CurrencyText
            value={row.values?.[date.iso] ?? 0}
            strong={row.isGroup}
          />
        ),
        sortAccessor: (row) => row.values?.[date.iso] ?? 0,
        resizable: true,
      })) ?? [];

    return [
      {
        key: "description",
        header: "Descrição",
        width: 360,
        overflow: "wrap",
        cell: (row) => (
          <span
            className={`block ${
              row.isGroup
                ? "font-semibold"
                : "pl-5 text-neutral-700 dark:text-neutral-300"
            }`}
          >
            {row.description}
          </span>
        ),
        thClassName:
          "sticky left-0 z-30 bg-neutral-200/95 dark:bg-neutral-800 shadow-[2px_0_0_rgba(148,163,184,0.45)]",
        tdClassName: (row, index) =>
          [
            "sticky left-0 z-[5] border-r border-neutral-300 shadow-[2px_0_0_rgba(148,163,184,0.28)] dark:border-neutral-700",
            stickyDescriptionSurfaceClass(row, index),
          ].join(" "),
        resizable: true,
      },
      ...dateColumns,
    ];
  }, [report?.dates]);

  async function onClickConsultar() {
    try {
      if (storeIds.length === 0) {
        throw new Error("Selecione pelo menos uma loja.");
      }
      if (!initialDate || !finalDate) {
        throw new Error("Informe data inicial e final.");
      }
      if (finalDate < initialDate) {
        throw new Error("Data final não pode ser menor que a data inicial.");
      }

      setLoading(true);
      const result = await fetchFluxoMensal({
        storeIds,
        initialDate,
        finalDate,
      });

      setReport(result);
      setHasSearched(true);
      setBasePreparing(false);
      setActiveTab("resumo");
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Erro ao consultar Fluxo Mensal.";

      toast.error(message, {
        position: "top-right",
        autoClose: 5000,
        hideProgressBar: false,
        pauseOnHover: true,
        draggable: true,
        theme: "dark",
      });
    } finally {
      setLoading(false);
    }
  }

  const hasReport = !!report && report.summary.daily.length > 0;

  return (
    <Layout title="Fluxo Mensal">
      <ContentLoader open={loading} label="Consultando..." />

      <div className="flex h-full min-h-0 flex-col">
        <div className="mb-4 flex-none rounded-2xl border border-neutral-300 bg-neutral-50/95 p-4 shadow-sm shadow-neutral-200/60 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:shadow-none">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
            <div className="md:col-span-1">
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Lojas
              </label>
              <StoreMultiSelect
                permissionCode={PERMISSION_CODE}
                value={storeIds}
                onChange={(ids) => setStoreIds(ids.map(String))}
                placeholder="Selecione as lojas..."
                onlyActive
                className="w-full"
                syncUrl
                urlParamKey="storeIds"
                legacyUrlKeys={["storeId", "loja", "lojas"]}
                replaceHistory
                autoSelectIfSingle
              />
            </div>

            <div className="md:col-span-3">
              <DateRange
                start={initialDate}
                end={finalDate}
                onChange={({ start, end }) => {
                  setInitialDate(start);
                  setFinalDate(end);
                }}
                syncUrl
                startKey="initialDate"
                endKey="finalDate"
                startLegacyKeys={["dataInicial", "start"]}
                endLegacyKeys={["dataFinal", "end"]}
                replaceHistory
                autoOrder={false}
                onEnter={onClickConsultar}
              />
            </div>

            <div className="flex items-end md:col-span-1">
              <DefaultButton
                type="submit"
                className="w-full md:w-auto"
                onClick={onClickConsultar}
                disabled={loading}
              >
                {loading ? "Consultando..." : "Consultar"}
              </DefaultButton>
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          {!hasSearched && (
            <EmptyState message="Informe loja, período e consulte o relatório." />
          )}

          {hasSearched && !hasReport && (
            <EmptyState message="Nenhum resultado encontrado para os filtros informados." />
          )}

          {hasReport && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-300 bg-neutral-50/85 text-neutral-900 shadow-sm shadow-neutral-300/50 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:text-neutral-100 dark:shadow-none">
              <div className="flex flex-col gap-3 border-b border-neutral-300 bg-neutral-100/90 px-4 py-3 dark:border-neutral-700 dark:bg-transparent lg:flex-row lg:items-center lg:justify-between">
                <div
                  className="inline-flex rounded-lg border border-neutral-300 bg-white p-1 dark:border-neutral-700 dark:bg-neutral-900/50"
                  role="tablist"
                  aria-label="Visualização do Fluxo Mensal"
                >
                  <TabButton
                    active={activeTab === "resumo"}
                    onClick={() => {
                      setBasePreparing(false);
                      setActiveTab("resumo");
                    }}
                  >
                    Resumo
                  </TabButton>
                  <TabButton
                    active={activeTab === "base"}
                    onClick={() => {
                      if (activeTab !== "base") {
                        setBasePreparing(true);
                        setActiveTab("base");
                      }
                    }}
                  >
                    Base
                  </TabButton>
                </div>
              </div>

              {activeTab === "resumo" && (
                <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <div className="inline-flex max-w-full items-center gap-2 overflow-hidden rounded-lg border border-neutral-300 bg-white/90 px-3 py-1.5 shadow-sm dark:border-neutral-700 dark:bg-neutral-900/25">
                      <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                        Saldo Anterior
                      </span>
                      <span
                        className="h-4 w-px shrink-0 bg-neutral-300 dark:bg-neutral-700"
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm">
                        <CurrencyText
                          value={report.summary.previousBalance}
                          strong
                        />
                      </span>
                    </div>
                    <InfoHint
                      ariaLabel="Entenda como o resumo do fluxo de caixa é calculado"
                      title="Como o resumo é calculado"
                      placement="bottom-end"
                      panelClassName="!w-[calc(100vw-7rem)] max-h-[60vh] overflow-y-auto sm:!w-80 sm:left-0 sm:right-auto"
                      content={
                        <div className="space-y-3">
                          <p>
                            O resumo é calculado com base nas informações do
                            relatório de Fluxo de Caixa do VRMaster.
                          </p>

                          <div>
                            <p className="font-semibold text-neutral-800 dark:text-neutral-100">
                              Crédito
                            </p>
                            <p>Soma dos recebimentos do dia:</p>
                            <ul className="list-disc space-y-1 pl-4">
                              <li>( + ) RECEBIMENTO CAIXA</li>
                              <li>( + ) RECEBIMENTO VENDA PRAZO</li>
                              <li>( + ) RECEBIMENTO DEVOLUCAO</li>
                              <li>( + ) RECEBIMENTO CREDITO ROTATIVO</li>
                              <li>( + ) RECEBIMENTO VERBA</li>
                              <li>( + ) RECEBIMENTO CONVENIO</li>
                            </ul>
                          </div>

                          <div>
                            <p className="font-semibold text-neutral-800 dark:text-neutral-100">
                              Previsão Crédito
                            </p>
                            <ul className="list-disc space-y-1 pl-4">
                              <li>( + ) VENDA A VISTA</li>
                            </ul>
                          </div>

                          <div>
                            <p className="font-semibold text-neutral-800 dark:text-neutral-100">
                              Débito
                            </p>
                            <ul className="list-disc space-y-1 pl-4">
                              <li>( - ) PAGAMENTO FORNECEDOR</li>
                            </ul>
                          </div>

                          <div>
                            <p className="font-semibold text-neutral-800 dark:text-neutral-100">
                              Saldo Operacional
                            </p>
                            <p>Crédito + Previsão Crédito - Débito.</p>
                          </div>

                          <div>
                            <p className="font-semibold text-neutral-800 dark:text-neutral-100">
                              Saldo Acumulado
                            </p>
                            <p>
                              Saldo Acumulado do dia anterior + Saldo
                              Operacional do dia.
                            </p>
                          </div>
                        </div>
                      }
                    />
                  </div>

                  <div className="relative min-h-0 flex-1">
                    <SimpleTable<FluxoMensalDailySummary>
                      columns={summaryColumns}
                      data={report.summary.daily}
                      loading={loading}
                      emptyMessage="Nenhum registro encontrado."
                      stickyHeader
                      defaultSort={{ key: "date", direction: "asc" }}
                      getRowKey={(row) => row.date}
                      wrapperClassName="h-full min-h-0 overflow-auto bg-white/95 dark:bg-transparent"
                      tableClassName="min-w-[1050px] w-full border-collapse bg-white text-left text-sm dark:bg-transparent"
                      headerWrapperClassName="bg-neutral-200/95 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
                      headerCellClassName="border border-neutral-300 text-[11px] font-semibold uppercase tracking-wide dark:border-neutral-700"
                      cellBaseClassName="border border-neutral-300/80 dark:border-neutral-700"
                      rowClassName={(_row, index) =>
                        `${index % 2 === 0 ? "bg-white dark:bg-transparent" : "bg-neutral-100/75 dark:bg-neutral-900/20"} hover:bg-neutral-200/70 dark:hover:bg-neutral-800/60`
                      }
                      footerRow={{
                        sticky: true,
                        cellClassName:
                          "border-t-2 border-neutral-400 bg-neutral-200 font-semibold text-neutral-900 shadow-[0_-2px_8px_rgba(15,23,42,0.14)] dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100",
                        cells: {
                          date: "TOTAL",
                          credit: (
                            <CurrencyText
                              value={report.summary.totals.credit}
                              strong
                            />
                          ),
                          forecastCredit: (
                            <CurrencyText
                              value={report.summary.totals.forecastCredit}
                              strong
                            />
                          ),
                          debit: (
                            <CurrencyText
                              value={report.summary.totals.debit}
                              strong
                            />
                          ),
                          operationalBalance: (
                            <CurrencyText
                              value={report.summary.totals.operationalBalance}
                              strong
                            />
                          ),
                          accumulatedBalance: (
                            <CurrencyText
                              value={report.summary.totals.accumulatedBalance}
                              strong
                            />
                          ),
                        },
                      }}
                      exportOptions={{
                        enabled: true,
                        excel: true,
                        pdf: true,
                        filename: `${exportFilename}-resumo`,
                        sheetName: "Resumo",
                        headersOverride: [
                          "Data",
                          "Crédito",
                          "Previsão Crédito",
                          "Débito",
                          "Saldo Operacional",
                          "Saldo Acumulado",
                        ],
                        mapCell: (_value, row, col) => {
                          if (col.key === "date") return row.label;
                          return normalizeMoney(
                            row[col.key as keyof FluxoMensalDailySummary],
                          );
                        },
                        pdfOptions: {
                          orientation: "landscape",
                          title: "Fluxo Mensal - Resumo",
                        },
                      }}
                    />
                  </div>
                </div>
              )}

              {activeTab === "base" && (
                <div className="relative min-h-0 flex-1 p-4">
                  <ContentLoader
                    open={basePreparing}
                    label="Preparando base detalhada..."
                  />
                  {!basePreparing && (
                    <SimpleTable<DetailTableRow>
                      columns={detailColumns}
                      data={detailRows}
                      loading={loading}
                      emptyMessage="Nenhum registro encontrado."
                      stickyHeader
                      disableLocalSort
                      getRowKey={(row) =>
                        `${row.sequence}-${row.description}-${row.rowIndex}`
                      }
                      wrapperClassName="h-full min-h-0 overflow-auto bg-white/95 dark:bg-transparent"
                      tableClassName="w-max min-w-full border-collapse bg-white text-left text-sm dark:bg-transparent"
                      headerWrapperClassName="bg-neutral-200/95 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
                      headerCellClassName="border border-neutral-300 text-[11px] font-semibold uppercase tracking-wide dark:border-neutral-700"
                      cellBaseClassName="border border-neutral-300/80 dark:border-neutral-700"
                      rowClassName={(row, index) =>
                        [
                          "group",
                          row.isGroup ? "font-semibold" : "",
                          detailRowSurfaceClass(row, index),
                        ].join(" ")
                      }
                      exportOptions={{
                        enabled: true,
                        excel: true,
                        pdf: true,
                        filename: `${exportFilename}-base-detalhada`,
                        sheetName: "Base detalhada",
                        headersOverride: [
                          "Descrição",
                          ...report.dates.map((date) => date.label),
                        ],
                        mapCell: (_value, row, col) => {
                          if (col.key === "description") return row.description;
                          return normalizeMoney(row.values[col.key] ?? 0);
                        },
                        pdfOptions: {
                          orientation: "landscape",
                          title: "Fluxo Mensal - Base detalhada",
                        },
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-dashed border-neutral-400 bg-neutral-100/80 p-8 text-center text-neutral-800 shadow-sm shadow-neutral-200/50 dark:border-neutral-600 dark:bg-neutral-900/40 dark:text-neutral-300 dark:shadow-none">
      <p className="text-sm">{message}</p>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pilar-green/35 ${
        active
          ? "bg-pilar-green text-white shadow-sm"
          : "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}
