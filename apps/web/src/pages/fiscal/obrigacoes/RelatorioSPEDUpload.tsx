import { useState, useRef, useMemo } from "react";
import Layout from "../../../components/Layout";
import { useAuth } from "../../../hooks/useAuth";
import { useNavigate, useSearchParams } from "react-router-dom";
import PermissionGate from "../../../components/PermissionGate";
import { toast } from "react-toastify";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import DateRange from "../../../components/inputs/DateRange";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import PaginationBar from "../../../components/table/PaginationBar";
import DefaultButton from "../../../components/inputs/DefaultButton";

interface Arquivo {
  id: number;
  dataImportacao: string;
  mesRef: string;
  arquivoNome: string;
  user: { name: string };
  store: { storeName: string };
  statusAnalise: { descricao: string };
}

type PaginatedResponse<T> =
  | T[]
  | {
      items: T[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
    };

const API_BASE = "";
const MAX_SPED_FILE_SIZE = 100 * 1024 * 1024;

function authHeaders(token?: string | null): Record<string, string> {
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function formatFileSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

const GENERIC_API_MESSAGES = new Set([
  "bad request",
  "internal server error",
  "unexpected error",
]);

function formatErrorMessage(value: unknown): string | null {
  if (typeof value === "string") {
    const message = value.trim();
    if (!message || GENERIC_API_MESSAGES.has(message.toLowerCase()))
      return null;
    return message;
  }

  if (Array.isArray(value)) {
    const messages = value
      .map(formatErrorMessage)
      .filter((message): message is string => Boolean(message));
    return messages.length ? messages.join(" ") : null;
  }

  return null;
}

function extractErrorMessage(error: unknown): string | null {
  if (!error || typeof error !== "object") {
    return formatErrorMessage(error);
  }

  const source = error as Record<string, unknown>;
  const response =
    source.response && typeof source.response === "object"
      ? (source.response as Record<string, unknown>)
      : null;
  const responseData =
    response?.data && typeof response.data === "object"
      ? (response.data as Record<string, unknown>)
      : null;
  const data =
    source.data && typeof source.data === "object"
      ? (source.data as Record<string, unknown>)
      : null;

  const candidates = [
    responseData?.message,
    responseData?.error,
    data?.message,
    data?.error,
    source.message,
    source.error,
  ];

  for (const candidate of candidates) {
    const message = formatErrorMessage(candidate);
    if (message) return message;
  }

  return null;
}

async function getResponseError(response: Response) {
  const fallback = `Falha ao analisar o arquivo SPED (HTTP ${response.status}).`;

  try {
    const rawBody = await response.text();
    if (!rawBody.trim()) return fallback;

    try {
      return extractErrorMessage(JSON.parse(rawBody)) ?? fallback;
    } catch {
      return formatErrorMessage(rawBody) ?? fallback;
    }
  } catch {
    return fallback;
  }
}

export default function RelatorioSPEDUpload() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [sp, setSearchParams] = useSearchParams();

  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadInFlightRef = useRef(false);
  const [dragActive, setDragActive] = useState(false);

  // ======= Filtros (sincronizados pelos componentes) =======
  const [selectedStores, setSelectedStores] = useState<string[]>([]);
  const [dataInicial, setDataInicial] = useState<string>("");
  const [dataFinal, setDataFinal] = useState<string>("");

  // ======= Paginação (continua gerenciada aqui / URL) =======
  const [page, setPage] = useState<number>(() => {
    const p = Number(sp.get("page") || 1);
    return Number.isFinite(p) && p > 0 ? p : 1;
  });
  const [pageSize, setPageSize] = useState<number>(() => {
    const ps = Number(sp.get("pageSize") || 20);
    return Number.isFinite(ps) && ps > 0 ? ps : 20;
  });
  const [total, setTotal] = useState<number>(0);

  const [arquivos, setArquivos] = useState<Arquivo[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);

  async function consultar(nextPage = page, nextPageSize = pageSize) {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      // backend atual espera "lojas"
      if (selectedStores.length) qs.set("lojas", selectedStores.join(","));
      if (dataInicial) qs.set("initialDate", dataInicial);
      if (dataFinal) qs.set("finalDate", dataFinal);
      qs.set("page", String(nextPage));
      qs.set("pageSize", String(nextPageSize));

      const resp = await fetch(
        `${API_BASE}/api/analysis/sped/arquivo?${qs.toString()}`,
        {
          headers: {
            ...authHeaders(token),
            "Content-Type": "application/json",
          },
        },
      );

      if (!resp.ok) {
        throw new Error((await resp.text()) || "Erro ao consultar arquivos");
      }

      const payload: PaginatedResponse<Arquivo> = await resp.json();

      if (Array.isArray(payload)) {
        setArquivos(payload);
        setTotal(payload.length);
        setPage(1);
        setPageSize(payload.length || 20);
      } else {
        setArquivos(payload.items);
        setTotal(payload.total);
        setPage(payload.page);
        setPageSize(payload.pageSize);
      }
    } catch (e) {
      console.error("Erro ao consultar arquivos:", e);
    } finally {
      setLoading(false);
    }
  }

  // ⚠️ Sem auto-consulta: só consulta no botão ou ações explícitas (upload/paginação)

  const selectFile = (nextFile?: File) => {
    if (!nextFile) return;

    if (!nextFile.name.toLowerCase().endsWith(".txt")) {
      toast.error("Selecione um arquivo SPED no formato .txt.");
      return;
    }

    if (nextFile.size > MAX_SPED_FILE_SIZE) {
      toast.error("O arquivo SPED deve ter no máximo 100 MB.");
      return;
    }

    setFile(nextFile);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    selectFile(event.target.files?.[0]);
  };

  const openFilePicker = () => {
    if (uploading) return;
    if (fileInputRef.current) fileInputRef.current.value = "";
    fileInputRef.current?.click();
  };

  const removeFile = () => {
    if (uploading) return;
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (uploading) return;
    selectFile(event.dataTransfer.files?.[0]);
  };

  const handleUpload = async () => {
    if (!file || uploadInFlightRef.current) return;
    if (!token) {
      toast.error(
        "Sua sessão expirou. Entre novamente para analisar o arquivo.",
      );
      return;
    }

    uploadInFlightRef.current = true;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${API_BASE}/api/analysis/sped/upload`, {
        method: "POST",
        headers: authHeaders(token),
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getResponseError(response));
      }

      toast.success("Arquivo SPED analisado com sucesso!");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";

      // após upload, atualiza lista (ação explícita do usuário)
      consultar(1, pageSize);
    } catch (error) {
      console.error("Erro no upload:", error);
      toast.error(
        extractErrorMessage(error) ?? "Falha ao analisar o arquivo SPED.",
      );
    } finally {
      uploadInFlightRef.current = false;
      setUploading(false);
    }
  };

  function onClickConsultar() {
    // zera paginação e espelha na URL (apenas page/pageSize)
    setPage(1);
    const qs = new URLSearchParams(sp);
    qs.set("page", "1");
    qs.set("pageSize", String(pageSize));
    setSearchParams(qs, { replace: true });
    consultar(1, pageSize);
  }

  // ======= Column definition for SimpleTable =======
  const columns = useMemo<Column<Arquivo>[]>(() => {
    return [
      {
        key: "dataImportacao",
        header: "Data de Importação",
        sortable: true,
        sortAccessor: (a) => Date.parse(a.dataImportacao),
        resizable: true,
        cell: (a) => new Date(a.dataImportacao).toLocaleString("pt-BR"),
      },
      {
        key: "mesRef",
        header: "Mês de Referência",
        sortable: true,
        sortAccessor: (a) => Date.parse(a.mesRef),
        resizable: true,
        cell: (a) =>
          new Date(a.mesRef).toLocaleDateString("pt-BR", {
            month: "2-digit",
            year: "numeric",
          }),
      },
      {
        key: "usuario",
        header: "Usuário",
        sortable: true,
        sortAccessor: (a) => (a.user?.name || "").toLowerCase(),
        resizable: true,
        cell: (a) => a.user?.name,
      },
      {
        key: "loja",
        header: "Loja",
        sortable: true,
        sortAccessor: (a) => (a.store?.storeName || "").toLowerCase(),
        resizable: true,
        cell: (a) => a.store?.storeName,
      },
      {
        key: "status",
        header: "Status",
        sortable: true,
        sortAccessor: (a) => (a.statusAnalise?.descricao || "").toLowerCase(),
        resizable: true,
        cell: (a) => a.statusAnalise?.descricao,
      },
    ];
  }, []);

  return (
    <Layout title="Relatório ICMS - SPED">
      <div className="h-full p-4 md:p-6">
        <div className="mx-auto h-full max-w-[1400px] overflow-y-auto rounded-2xl border border-neutral-200 bg-white/95 p-4 text-neutral-800 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:text-neutral-100">
          {/* Upload + Ações */}
          <div className="mb-4 space-y-3">
            <h2 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">
              Arquivos
            </h2>
            <PermissionGate required="sped:upload">
              <div
                className={`rounded-2xl border-2 border-dashed p-4 transition-colors ${
                  dragActive
                    ? "border-pilar-green bg-pilar-green/10"
                    : "border-neutral-300 bg-neutral-50/80 dark:border-neutral-600 dark:bg-neutral-900/20"
                }`}
                onDragEnter={(event) => {
                  event.preventDefault();
                  if (!uploading) setDragActive(true);
                }}
                onDragOver={(event) => event.preventDefault()}
                onDragLeave={(event) => {
                  if (
                    !event.currentTarget.contains(event.relatedTarget as Node)
                  ) {
                    setDragActive(false);
                  }
                }}
                onDrop={handleDrop}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,text/plain"
                  className="hidden"
                  onChange={handleFileChange}
                  disabled={uploading}
                />

                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="font-medium text-neutral-800 dark:text-neutral-100">
                      Selecione ou arraste o arquivo SPED
                    </p>
                    <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                      Formato aceito: TXT, com até 100 MB.
                    </p>
                  </div>

                  {!file && (
                    <DefaultButton
                      type="button"
                      variant="secondary"
                      onClick={openFilePicker}
                      disabled={uploading}
                      className="shrink-0 border border-pilar-green"
                    >
                      Selecionar arquivo
                    </DefaultButton>
                  )}
                </div>

                {file && (
                  <div className="mt-4 flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-neutral-800/60">
                    <div className="min-w-0">
                      <p
                        className="truncate text-sm font-semibold text-neutral-800 dark:text-neutral-100"
                        title={file.name}
                      >
                        {file.name}
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        {formatFileSize(file.size)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <DefaultButton
                        type="button"
                        variant="secondary"
                        onClick={removeFile}
                        disabled={uploading}
                        className="border border-neutral-300"
                      >
                        Remover
                      </DefaultButton>
                      <DefaultButton
                        type="button"
                        variant="secondary"
                        onClick={openFilePicker}
                        disabled={uploading}
                        className="border border-pilar-green"
                      >
                        Trocar arquivo
                      </DefaultButton>
                      <DefaultButton
                        type="button"
                        onClick={handleUpload}
                        disabled={uploading}
                        aria-busy={uploading}
                      >
                        <span className="inline-flex items-center gap-2">
                          {uploading && (
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                          )}
                          {uploading
                            ? "Enviando arquivo..."
                            : "Enviar arquivo SPED"}
                        </span>
                      </DefaultButton>
                    </div>
                  </div>
                )}
              </div>
            </PermissionGate>
          </div>

          {/* Filtros */}
          <div className="mb-4 rounded-2xl border border-neutral-200 bg-white/90 p-4 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <div className="xl:col-span-5">
                <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Lojas
                </label>
                <StoreMultiSelect
                  permissionCode="sped:consultarRelatorioSPED"
                  value={selectedStores}
                  onChange={(ids) => setSelectedStores(ids.map(String))}
                  placeholder="Selecione as lojas..."
                  autoSelectIfSingle
                  onlyActive={false}
                  className="w-full"
                  // URL sync pelo próprio componente
                  syncUrl
                  urlParamKey="storeIds" // escreve 'storeIds' e lê 'lojas' como legado
                  legacyUrlKeys={["lojas"]}
                  replaceHistory
                />
              </div>

              <div className="xl:col-span-5">
                <DateRange
                  start={dataInicial}
                  end={dataFinal}
                  onChange={({ start, end }) => {
                    setDataInicial(start);
                    setDataFinal(end);
                  }}
                  // sem onEnter -> só consulta ao clicar
                  syncUrl
                  startKey="initialDate"
                  endKey="finalDate"
                  startLegacyKeys={["dataInicial", "start"]}
                  endLegacyKeys={["dataFinal", "end"]}
                  replaceHistory
                  autoOrder={false} // não reordenar durante digitação
                />
              </div>

              <div className="flex items-end xl:col-span-2">
                <DefaultButton
                  type="button"
                  onClick={onClickConsultar}
                  disabled={loading}
                  className="w-full"
                >
                  {loading && (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  )}
                  {loading ? "Consultando..." : "Consultar"}
                </DefaultButton>
              </div>
            </div>
          </div>

          {/* Tabela + Paginação */}
          <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white/80 text-neutral-800 dark:border-neutral-700 dark:bg-transparent dark:text-neutral-100">
            <PaginationBar
              total={total}
              page={page}
              pageSize={pageSize}
              loading={loading}
              className="border-b border-neutral-200 bg-neutral-50/70 dark:border-neutral-700 dark:bg-neutral-900/20"
              onPageChange={(next) => {
                const totalPages = Math.max(1, Math.ceil(total / pageSize));
                const nextClamped = Math.max(1, Math.min(next, totalPages));
                if (nextClamped === page) return;
                setPage(nextClamped);

                // paginação espelhada na URL (mantendo demais params)
                const qs = new URLSearchParams(sp);
                qs.set("page", String(nextClamped));
                setSearchParams(qs, { replace: true });

                consultar(nextClamped, pageSize);
              }}
              onPageSizeChange={(newSize) => {
                if (newSize === pageSize) return;
                setPageSize(newSize);
                setPage(1);

                const qs = new URLSearchParams(sp);
                qs.set("pageSize", String(newSize));
                qs.set("page", "1");
                setSearchParams(qs, { replace: true });

                consultar(1, newSize);
              }}
            />

            <SimpleTable<Arquivo>
              columns={columns}
              data={arquivos}
              loading={loading}
              emptyMessage="Nenhum arquivo encontrado."
              tableClassName="min-w-full border-collapse text-neutral-800 dark:text-neutral-100"
              headerWrapperClassName="bg-neutral-50 dark:bg-neutral-900/30"
              headerRowClassName="text-left text-xs uppercase tracking-wide text-neutral-600 dark:text-neutral-300"
              headerCellClassName="py-3 border-b border-neutral-200 font-semibold dark:border-neutral-700"
              bodyClassName="text-sm text-neutral-700 dark:text-neutral-100"
              cellBaseClassName="py-2.5 border-b border-neutral-200/80 dark:border-neutral-700"
              rowBaseClassName="cursor-pointer transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700/40"
              getRowKey={(row) => row.id}
              onRowDoubleClick={(row) =>
                navigate(`/relatorio_sped/analises/${row.id}`)
              }
              exportOptions={{
                enabled: true,
                excel: true,
                pdf: true,
                filename: "arquivos-sped",
                sheetName: "Arquivos SPED",
                mapCell: (_value, row, column) => {
                  switch (column.key) {
                    case "dataImportacao":
                      return new Date(row.dataImportacao).toLocaleString(
                        "pt-BR",
                      );
                    case "mesRef":
                      return new Date(row.mesRef).toLocaleDateString("pt-BR", {
                        month: "2-digit",
                        year: "numeric",
                      });
                    case "usuario":
                      return row.user?.name ?? "";
                    case "loja":
                      return row.store?.storeName ?? "";
                    case "status":
                      return row.statusAnalise?.descricao ?? "";
                    default:
                      return "";
                  }
                },
                pdfOptions: {
                  title: "Arquivos SPED",
                  orientation: "landscape",
                },
              }}
            />
          </div>
        </div>
      </div>
    </Layout>
  );
}
