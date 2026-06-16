import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../../components/Layout";
import CostCenterMultiSelect from "../../../components/inputs/CostCenterMultiSelect";
import DateRange from "../../../components/inputs/DateRange";
import DefaultButton from "../../../components/inputs/DefaultButton";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import ContentLoader from "../../../components/loading/ContentLoader";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import { useVendaDiariaCentroCusto } from "./hooks/useVendaDiariaCentroCusto";
import type {
  GetVendaDiariaCentroCustoParams,
  VendaDiariaCentroCustoRow,
} from "./types";

const PERMISSION_CODE = "venda-diaria-centro-custo:consultar";

function formatDate(value: unknown) {
  if (value == null || value === "") return "";
  const raw = String(value).slice(0, 10);
  const [year, month, day] = raw.split("-");
  if (!year || !month || !day) return String(value);
  return `${day}/${month}/${year}`;
}

function formatCurrency(value: unknown) {
  if (value == null || value === "") return "0,00";
  const numberValue = Number(value);
  if (Number.isNaN(numberValue)) return "0,00";

  return numberValue.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatStore(row: VendaDiariaCentroCustoRow) {
  const storeName = row.loja?.trim();
  if (storeName) {
    return `${storeName} (#${row.idLoja})`;
  }

  return `Loja ${row.idLoja}`;
}

function buildExportFilename(initialDate: string, finalDate: string) {
  if (!initialDate || !finalDate) {
    return "venda-diaria-centro-custo";
  }

  return `venda-diaria-centro-custo-${initialDate}-${finalDate}`;
}

export default function VendaDiariaCentroCustoPage() {
  const { token } = useAuth();
  const [sp, setSearchParams] = useSearchParams();
  const { fetchVendaDiariaCentroCusto } = useVendaDiariaCentroCusto(token);

  const [selectedStores, setSelectedStores] = useState<string[]>([]);
  const [selectedCostCenters, setSelectedCostCenters] = useState<string[]>([]);
  const [initialDate, setInitialDate] = useState("");
  const [finalDate, setFinalDate] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<VendaDiariaCentroCustoRow[]>([]);

  const exportFilename = useMemo(
    () => buildExportFilename(initialDate, finalDate),
    [finalDate, initialDate],
  );
  const totalVenda = useMemo(
    () => rows.reduce((acc, row) => acc + Number(row.totalVenda ?? 0), 0),
    [rows],
  );

  const columns = useMemo<Column<VendaDiariaCentroCustoRow>[]>(
    () => [
      {
        key: "data",
        header: "Data",
        width: 120,
        cell: (row) => formatDate(row.data),
        sortAccessor: (row) => row.data,
        sortable: true,
        resizable: true,
      },
      {
        key: "loja",
        header: "Loja",
        width: 220,
        overflow: "wrap",
        cell: (row) => formatStore(row),
        sortAccessor: (row) => formatStore(row),
        sortable: true,
        resizable: true,
      },
      {
        key: "centroCusto",
        header: "Centro de custo",
        width: 280,
        overflow: "wrap",
        cell: (row) => row.centroCusto,
        sortAccessor: (row) => row.centroCusto,
        sortable: true,
        resizable: true,
      },
      {
        key: "totalVenda",
        header: "Total Venda",
        align: "right",
        width: 160,
        cell: (row) => formatCurrency(row.totalVenda),
        sortAccessor: (row) => Number(row.totalVenda ?? 0),
        sortable: true,
        resizable: true,
      },
    ],
    [],
  );

  async function onClickConsultar() {
    try {
      if (!initialDate || !finalDate) {
        throw new Error("Informe data inicial e final.");
      }

      const qs = new URLSearchParams(sp);
      setSearchParams(qs, { replace: true });
      setLoading(true);

      const params: GetVendaDiariaCentroCustoParams = {
        initialDate,
        finalDate,
        storeIds: selectedStores,
        costCenterIds: selectedCostCenters,
      };

      const result = await fetchVendaDiariaCentroCusto(params);
      setRows(Array.isArray(result) ? result : []);
      setHasSearched(true);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Erro ao consultar Venda diaria por centro de custo.";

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

  return (
    <Layout title="Venda diaria por centro de custo">
      <ContentLoader open={loading} label="Consultando..." />

      <div className="flex h-full min-h-0 flex-col">
        <div className="mb-4 flex-none rounded-2xl border border-neutral-300 bg-neutral-50/95 p-4 shadow-sm shadow-neutral-200/60 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:shadow-none">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
            <div className="md:col-span-1">
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Lojas
              </label>
              <StoreMultiSelect
                permissionCode={PERMISSION_CODE}
                value={selectedStores}
                onChange={(ids) => setSelectedStores(ids.map(String))}
                placeholder="Selecione as lojas..."
                autoSelectIfSingle
                onlyActive
                className="w-full"
                syncUrl
                urlParamKey="storeIds"
                legacyUrlKeys={["storeId", "lojas"]}
                replaceHistory
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Centro de custo
              </label>
              <CostCenterMultiSelect
                value={selectedCostCenters}
                onChange={(ids) => setSelectedCostCenters(ids.map(String))}
                placeholder="Selecione os centro custos..."
                onlyActive
                includeNoCostCenterOption
                className="w-full"
                syncUrl
                urlParamKey="costCenterIds"
                legacyUrlKeys={["costCenterId", "centrocustos"]}
                replaceHistory
                autoSelectIfSingle={false}
              />
            </div>

            <div className="md:col-span-2">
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
            <div className="rounded-lg border border-dashed border-neutral-400 bg-neutral-100/80 p-8 text-center text-neutral-800 shadow-sm shadow-neutral-200/50 dark:border-neutral-600 dark:bg-neutral-900/40 dark:text-neutral-300 dark:shadow-none">
              <p className="text-sm">Informe o periodo e consulte o relatorio.</p>
            </div>
          )}

          {hasSearched &&
            (rows.length > 0 ? (
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-300 bg-neutral-50/85 text-neutral-900 shadow-sm shadow-neutral-300/50 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:text-neutral-100 dark:shadow-none">
                <div className="border-b border-neutral-300 bg-neutral-100/90 px-4 py-3 dark:border-neutral-700 dark:bg-transparent">
                  <h3 className="text-lg font-semibold text-neutral-800 dark:text-neutral-100">
                    Venda diaria por centro de custo
                  </h3>
                </div>

                <div className="relative min-h-0 flex-1">
                  <SimpleTable<VendaDiariaCentroCustoRow>
                    columns={columns}
                    data={rows}
                    loading={loading}
                    emptyMessage="Nenhum registro encontrado."
                    stickyHeader
                    defaultSort={{ key: "data", direction: "asc" }}
                    getRowKey={(row, index) =>
                      `${row.data}-${row.idLoja}-${row.idCentroCusto}-${index}`
                    }
                    wrapperClassName="h-full min-h-0 overflow-auto bg-white/95 dark:bg-transparent"
                    tableClassName="min-w-[780px] w-full border-collapse bg-white text-left text-sm dark:bg-transparent"
                    headerWrapperClassName="bg-neutral-200/95 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
                    headerCellClassName="border border-neutral-300 text-[11px] font-semibold uppercase tracking-wide dark:border-neutral-700"
                    cellBaseClassName="border border-neutral-300/80 dark:border-neutral-700"
                    footerRow={{
                      sticky: true,
                      cellClassName:
                        "border-t-2 border-neutral-400 bg-neutral-200 font-semibold text-neutral-900 shadow-[0_-2px_8px_rgba(15,23,42,0.14)] dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100",
                      cells: {
                        data: "TOTAL",
                        totalVenda: formatCurrency(totalVenda),
                      },
                    }}
                    rowClassName={(_row, index) =>
                      `${index % 2 === 0 ? "bg-white dark:bg-transparent" : "bg-neutral-100/75 dark:bg-neutral-900/20"} hover:bg-neutral-200/70 dark:hover:bg-neutral-800/60`
                    }
                    exportOptions={{
                      enabled: true,
                      excel: true,
                      pdf: true,
                      filename: exportFilename,
                      sheetName: "Venda diaria centro custo",
                      pdfOptions: {
                        orientation: "landscape",
                        title: "Venda diaria por centro de custo",
                      },
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-neutral-400 bg-neutral-100/80 p-8 text-center text-neutral-800 shadow-sm shadow-neutral-200/50 dark:border-neutral-600 dark:bg-neutral-900/40 dark:text-neutral-300 dark:shadow-none">
                <p className="text-sm">Nenhum resultado encontrado.</p>
              </div>
            ))}
        </div>
      </div>
    </Layout>
  );
}
