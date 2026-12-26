import { useEffect, useMemo, useRef, useState } from "react";
import ShowChart from "@mui/icons-material/ShowChart";
import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import clsx from "clsx";
import Layout from "../../../components/Layout";
import InfoHint from "../../../components/InfoHint";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import DateRange from "../../../components/inputs/DateRange";
import DefaultButton from "../../../components/inputs/DefaultButton";
import {
  fieldControlInteractiveClass,
  fieldLabelClass,
} from "../../../components/inputs/styles";
import ContentLoader from "../../../components/loading/ContentLoader";
import ExportButtons from "../../../components/table/ExportButtons";
import { useAuth } from "../../../hooks/useAuth";
import { fetchFluxoReal } from "./api";
import type { FluxoRealResponse } from "./types";
import {
  dateBR,
  entryTotals,
  filterEntries,
  lastWeek,
  queryTime,
  today,
  validationError,
  weekdayBR,
  type OpenDetails,
  type View,
} from "./presentation";
import { exportFlow } from "./export";
import PeriodCards from "./PeriodCards";
import Summary from "./Summary";
import Entries from "./Entries";

const permissionCode = "fluxo-real:consultar";

export default function FluxoRealPage() {
  const { token, userId } = useAuth();
  return (
    <Layout title="Fluxo de Caixa Real">
      <FlowQuery key={userId} token={token} />
    </Layout>
  );
}

function FlowQuery({ token }: { token: string | null | undefined }) {
  const [storeIds, setStoreIds] = useState<number[]>([]);
  const [dates, setDates] = useState(lastWeek);
  const [report, setReport] = useState<FluxoRealResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function consult() {
    if (request.current) return;
    const filters = { storeIds, ...dates };
    const invalid = validationError(filters);
    if (invalid) {
      setError(invalid);
      return;
    }

    const next = new AbortController();
    request.current = next;
    setReport(null);
    setLoading(true);
    setError(null);
    try {
      const result = await fetchFluxoReal(token, filters, next.signal);
      if (!next.signal.aborted) setReport(result);
    } catch (err) {
      if (!next.signal.aborted)
        setError(
          err instanceof Error
            ? err.message
            : "Falha ao consultar o Fluxo de Caixa Real.",
        );
    } finally {
      request.current = null;
      if (!next.signal.aborted) setLoading(false);
    }
  }

  const matches =
    report &&
    report.filters.initialDate === dates.initialDate &&
    report.filters.finalDate === dates.finalDate &&
    report.filters.storeIds.length === storeIds.length &&
    storeIds.every((id) => report.filters.storeIds.includes(id));

  return (
    <div className="flex h-full min-w-0 flex-col gap-3 text-sm text-neutral-900 tabular-nums dark:text-neutral-100">
      <ContentLoader open={loading} label="Consultando o fluxo de caixa..." />
      <div className="grid shrink-0 items-end gap-3 rounded-2xl border border-neutral-300 bg-neutral-50 px-4 py-3 shadow-sm md:grid-cols-[1.35fr_2fr_minmax(120px,0.54fr)] md:gap-4 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <div className="min-w-0" role="group" aria-label="Lojas">
          <span className={fieldLabelClass}>Lojas</span>
          <StoreMultiSelect
            permissionCode={permissionCode}
            onlyActive
            value={storeIds}
            onChange={(ids) => {
              setStoreIds([...new Set(ids.map(Number))]);
              setError(null);
            }}
            className="w-full"
            legacyUrlKeys={["storeId", "loja", "lojas"]}
          />
        </div>
        <DateRange
          start={dates.initialDate}
          end={dates.finalDate}
          max={today()}
          disabled={loading}
          onChange={({ start, end }) => {
            setDates({ initialDate: start, finalDate: end });
            setError(null);
          }}
          className="min-w-0 [&_input]:min-w-0"
          onEnter={consult}
        />
        <DefaultButton onClick={consult} disabled={loading} className="w-full">
          {loading ? "Consultando..." : "Consultar"}
        </DefaultButton>
      </div>
      {error && (
        <div
          className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800 dark:border-red-700 dark:bg-red-950/40 dark:text-red-200"
          role="alert"
        >
          {error}
        </div>
      )}
      {report && matches && report.daily.length > 0 ? (
        <FlowReport report={report} />
      ) : (
        !loading &&
        !error && (
          <div
            role="status"
            className="rounded-lg border border-dashed border-neutral-400 p-8 text-center text-neutral-700 dark:border-neutral-600 dark:text-neutral-300"
          >
            {!report
              ? "Selecione as lojas e consulte um período de até 93 dias."
              : !matches
                ? "Os filtros mudaram. Clique em Consultar para atualizar os resultados."
                : "Nenhum resultado encontrado para as lojas e o período selecionados."}
          </div>
        )
      )}
    </div>
  );
}

function FlowReport({ report }: { report: FluxoRealResponse }) {
  const [view, setView] = useState<View>("summary");
  const [day, setDay] = useState("");
  const [search, setSearch] = useState("");
  const [showChart, setShowChart] = useState(true);
  const [opening, setOpening] = useState(false);
  const entries = useMemo(
    () => filterEntries(report, view, day, search),
    [report, view, day, search],
  );
  const totals = useMemo(() => entryTotals(entries), [entries]);
  const summary = view === "summary";
  const canChart = report.totals.initial !== null;
  const exportData = {
    report,
    view,
    day,
    entries,
    totals,
    filtered: !!search.trim(),
  };
  const openDetails: OpenDetails = (next, date = "") => {
    setDay(date);
    setSearch("");
    setView(next);
  };
  const warnings = [...report.warnings];
  if (!report.payments.length && !report.receipts.length)
    warnings.push("Sem movimentações no período selecionado.");
  const tab = (selected: boolean) =>
    clsx(
      "cursor-pointer rounded-md px-3 py-1.5 font-medium",
      selected
        ? "bg-pilar-green text-white shadow-sm"
        : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800",
    );
  return (
    <>
      <PeriodCards
        report={report}
        openDetails={openDetails}
        showPeriod={!summary}
        opening={opening}
        setOpening={setOpening}
      />
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-xs text-neutral-600 dark:text-neutral-300">
        <span className="min-w-0 break-words">
          {report.stores.map((store) => store.name).join(", ")} ·{" "}
          {dateBR(report.filters.initialDate)} a{" "}
          {dateBR(report.filters.finalDate)}
        </span>
        <span>Consultado em {queryTime(report.queriedAt)} (Brasília)</span>
        {warnings.length > 0 && (
          <div
            role="status"
            className="flex w-full gap-1.5 text-amber-800 dark:text-amber-300"
          >
            <WarningAmberOutlined sx={{ fontSize: 16 }} />
            <span>{warnings.join(" ")}</span>
          </div>
        )}
      </div>
      <section className="flex min-w-0 flex-auto flex-col rounded-xl border border-neutral-300 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-neutral-200 bg-neutral-50 p-2 sm:px-4 sm:py-3 dark:border-neutral-700 dark:bg-pilar-default-bg-dark">
          <div className="flex items-center gap-2">
            <div
              className="flex gap-0.5 rounded-lg border border-neutral-300 bg-white p-1 dark:border-neutral-700 dark:bg-neutral-900"
              role="group"
              aria-label="Visualização"
            >
              <button
                aria-pressed={summary}
                className={tab(summary)}
                onClick={() => {
                  setView("summary");
                  setDay("");
                  setSearch("");
                }}
              >
                Resumo diário
              </button>
              <button
                aria-pressed={!summary}
                className={tab(!summary)}
                onClick={() => {
                  if (summary) openDetails("payments");
                }}
              >
                Lançamentos
              </button>
            </div>
            <InfoHint
              ariaLabel="Como o fluxo é calculado"
              title="Como o fluxo é calculado"
              placement="bottom-end"
              panelClassName="!w-[min(19rem,calc(100vw-7rem))] sm:left-0 sm:right-auto max-h-[45vh] overflow-auto"
              content={
                <>
                  <p>
                    A abertura usa a última posição anterior ao período de cada
                    conta habilitada no VRMaster.
                  </p>
                  <p>
                    Os recebimentos usam a data de baixa. O detalhe discrimina
                    taxas, compensações e valores encaminhados ao caixa.
                  </p>
                  <p>
                    O total pago soma parcelas líquidas e adiantamentos na data
                    de pagamento. O uso de um adiantamento reduz a parcela.
                  </p>
                  <p>
                    O saldo final soma os recebimentos à abertura e subtrai o
                    total pago. Abre o dia seguinte e pode diferir do extrato
                    bancário.
                  </p>
                </>
              }
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-2 hidden text-[13px] text-neutral-600 lg:inline dark:text-neutral-300">
              Valores em R$
            </span>
            {summary ? (
              canChart && (
                <button
                  className={clsx(
                    fieldControlInteractiveClass,
                    "!w-auto inline-flex items-center gap-1.5 !text-[13px] font-medium",
                  )}
                  aria-expanded={showChart}
                  onClick={() => setShowChart(!showChart)}
                >
                  <ShowChart sx={{ fontSize: 18 }} />
                  {showChart ? "Ocultar gráfico" : "Mostrar gráfico"}
                </button>
              )
            ) : (
              <label className="inline-flex items-center gap-2">
                <span className="hidden text-[13px] font-medium xl:inline">
                  Lançamentos de
                </span>
                <select
                  className={clsx(fieldControlInteractiveClass, "!w-auto")}
                  value={day}
                  aria-label="Dia dos lançamentos"
                  onChange={(e) => openDetails(view, e.target.value)}
                >
                  <option value="">Todo o período</option>
                  {report.daily.map((row) => (
                    <option key={row.date} value={row.date}>
                      {dateBR(row.date)} · {weekdayBR(row.date)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="mx-1 h-5 w-px bg-neutral-300 dark:bg-neutral-600" />
            <ExportButtons
              disabled={!summary && !entries.length}
              onExcel={() => exportFlow("xlsx", exportData)}
              onPDF={() => exportFlow("pdf", exportData)}
            />
          </div>
        </div>
        {summary ? (
          <Summary
            report={report}
            showChart={showChart && canChart}
            openDetails={openDetails}
            openAccounts={() => setOpening(true)}
          />
        ) : (
          <Entries
            key={view + day}
            report={report}
            view={view}
            rows={entries}
            totals={totals}
            search={search}
            setSearch={setSearch}
            select={(next) => openDetails(next, day)}
          />
        )}
      </section>
    </>
  );
}
