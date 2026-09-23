import AddIcon from "@mui/icons-material/Add";
import RefreshIcon from "@mui/icons-material/Refresh";
import SearchIcon from "@mui/icons-material/Search";
import SyncIcon from "@mui/icons-material/Sync";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import Layout from "../../../components/Layout";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import { useAuth } from "../../../hooks/useAuth";
import { hasPermission, type PermissionBag } from "../../../services/permission";
import { dataDictionaryApi } from "./api";
import DataDictionaryEntityEditor from "./DataDictionaryEntityEditor";
import IntrospectionImportModal from "./IntrospectionImportModal";
import type { DataDictionaryEntityDetail, DataDictionaryEntitySummary, DataDictionarySource, DataDictionarySyncStatus } from "./types";

export default function DataDictionaryPage() {
  const { token, permissions, userId } = useAuth();
  const [source, setSource] = useState<DataDictionarySource | "ALL">("ALL");
  const [active, setActive] = useState("ALL");
  const [search, setSearch] = useState("");
  const [catalog, setCatalog] = useState<DataDictionaryEntitySummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<DataDictionaryEntityDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [listError, setListError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<DataDictionarySyncStatus | null>(null);
  const [syncError, setSyncError] = useState("");
  const [statusError, setStatusError] = useState("");
  const statusRequest = useRef<AbortController | null>(null);
  const syncRequest = useRef<AbortController | null>(null);
  const [revision, setRevision] = useState(0);
  const canMaintain = userId === 0 || hasPermission((permissions ?? []) as PermissionBag, "data-dictionary:manter");
  const syncRunning = syncing || syncStatus?.state === "running";
  const syncFailure = syncError || statusError || (syncStatus?.state === "error" ? syncStatus.error || "Falha ao sincronizar PDT_CONNECT." : "");

  useEffect(() => {
    setSyncStatus(null);
    setSyncError("");
    setStatusError("");
    setSyncing(false);
    return () => { syncRequest.current?.abort(); };
  }, [token]);

  useEffect(() => {
    if (syncing) return;
    const controller = new AbortController();
    statusRequest.current = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let observedRunning = false;
    async function loadStatus() {
      try {
        const status = await dataDictionaryApi.syncStatus(token, controller.signal);
        if (controller.signal.aborted) return;
        setSyncStatus(status);
        setStatusError("");
        if (status.state === "running") {
          observedRunning = true;
          timer = setTimeout(() => void loadStatus(), 2000);
        } else if (observedRunning && status.state === "success") {
          setRevision((value) => value + 1);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSyncStatus(null);
          setStatusError("Não foi possível consultar a sincronização do PDT_CONNECT. Clique em Atualizar para tentar novamente.");
        }
      }
    }
    void loadStatus();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [token, revision, syncing]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingList(true);
    setListError("");
    dataDictionaryApi.listEntities(token, {}, controller.signal)
      .then((items) => { if (!controller.signal.aborted) setCatalog(items); })
      .catch((cause) => { if (!controller.signal.aborted) setListError(cause instanceof Error ? cause.message : "Falha ao carregar entidades."); })
      .finally(() => { if (!controller.signal.aborted) setLoadingList(false); });
    return () => controller.abort();
  }, [token, revision]);

  const entities = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return catalog.filter((item) => (source === "ALL" || item.source === source)
      && (active === "ALL" || item.active === (active === "ACTIVE"))
      && (!term || [item.label, item.schemaName, item.objectName].join(" ").toLocaleLowerCase().includes(term)));
  }, [catalog, source, active, search]);
  const visibleId = entities.some((item) => item.id === selectedId) ? selectedId : entities[0]?.id ?? null;

  useEffect(() => {
    if (visibleId === null) return;
    const controller = new AbortController();
    setLoadingDetail(true);
    setDetailError("");
    dataDictionaryApi.getEntity(token, visibleId, controller.signal)
      .then((item) => { if (!controller.signal.aborted) setDetail(item); })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setDetail(null);
          setDetailError(cause instanceof Error ? cause.message : "Falha ao carregar entidade.");
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoadingDetail(false); });
    return () => controller.abort();
  }, [visibleId, token, revision]);

  async function reloadCurrent() { setSyncError(""); setRevision((value) => value + 1); }
  async function synchronize() {
    if (!canMaintain || syncRunning) return;
    statusRequest.current?.abort();
    const controller = new AbortController();
    syncRequest.current = controller;
    setSyncing(true);
    setSyncError("");
    try {
      const status = await dataDictionaryApi.syncPdt(token, controller.signal);
      if (controller.signal.aborted) return;
      setSyncStatus(status);
      if (status.state === "error") throw new Error(status.error || "Falha ao sincronizar PDT_CONNECT.");
      if (status.state === "success") {
        toast.success("PDT_CONNECT sincronizado.");
        await reloadCurrent();
      }
    } catch (cause) {
      if (!controller.signal.aborted) setSyncError(cause instanceof Error ? cause.message : "Falha ao sincronizar PDT_CONNECT.");
    } finally { if (!controller.signal.aborted) setSyncing(false); }
  }

  return (
    <Layout title="Dicionário de Dados">
      <div className="flex min-h-[520px] w-full flex-col gap-3 text-neutral-900 dark:text-neutral-100 lg:h-full lg:min-h-0" data-testid="dictionary-workspace">
        <section className="flex shrink-0 flex-wrap items-end gap-3 rounded-xl border border-neutral-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-900/35">
          <div className="w-44"><DefaultSelect label="Fonte" value={source} syncUrl={false} options={[
            { value: "ALL", label: "Todas as fontes" }, { value: "VRMASTER", label: "VRMASTER" }, { value: "PDT_CONNECT", label: "PDT_CONNECT" },
          ]} onChangeValue={(value) => setSource(value as typeof source)} /></div>
          <div className="w-32"><DefaultSelect label="Status" value={active} syncUrl={false} options={[
            { value: "ALL", label: "Todos" }, { value: "ACTIVE", label: "Ativos" }, { value: "INACTIVE", label: "Inativos" },
          ]} onChangeValue={(value) => setActive(String(value))} /></div>
          <div className="min-w-48 flex-1"><DefaultInput label="Buscar entidade" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nome, schema ou tabela" iconLeft={<SearchIcon fontSize="small" />} /></div>
          <DefaultButton type="button" variant="secondary" disabled={loadingList} onClick={() => void reloadCurrent()} iconLeft={<RefreshIcon fontSize="small" />}>Atualizar</DefaultButton>
          {canMaintain && <>
            <DefaultButton type="button" variant="secondary" disabled={syncRunning} onClick={() => void synchronize()} iconLeft={<SyncIcon fontSize="small" />}>{syncRunning ? "Sincronizando..." : syncStatus?.state === "error" ? "Tentar sincronizar PDT" : "Sincronizar PDT"}</DefaultButton>
            <DefaultButton type="button" onClick={() => setImportOpen(true)} iconLeft={<AddIcon fontSize="small" />}>Importar</DefaultButton>
          </>}
        </section>
        {syncFailure && <div role="alert" className="shrink-0 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><span className="font-medium">Sincronização PDT_CONNECT: </span>{syncFailure}</div>}
        {syncRunning && <p role="status" className="shrink-0 px-1 text-xs text-neutral-500">Sincronizando PDT_CONNECT...</p>}
        {listError && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{listError}</div>}
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[270px_minmax(0,1fr)]">
          <aside className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900/35">
            <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 dark:border-neutral-700">
              <h2 className="font-semibold">Entidades</h2><span role="status" className="text-xs text-neutral-500">{loadingList ? "Carregando..." : entities.length}</span>
            </div>
            <div className="max-h-64 min-h-0 flex-1 overflow-y-auto lg:max-h-none">
              {!loadingList && entities.length === 0 && <p className="p-5 text-sm text-neutral-500">Nenhuma entidade encontrada.</p>}
              {entities.map((entity) => (
                <button key={entity.id} type="button" aria-pressed={visibleId === entity.id} onClick={() => setSelectedId(entity.id)}
                  className={"w-full cursor-pointer border-b border-neutral-100 px-4 py-3 text-left transition-colors dark:border-neutral-800 " + (visibleId === entity.id ? "bg-emerald-50 ring-1 ring-inset ring-pilar-green/30 dark:bg-emerald-500/10" : "hover:bg-neutral-50 dark:hover:bg-white/[0.03]")}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="break-words font-medium">{entity.label}</p>
                    <span className={"mt-1.5 h-2 w-2 shrink-0 rounded-full " + (entity.isPresent === false ? "bg-amber-500" : entity.active ? "bg-emerald-500" : "bg-neutral-400")} title={entity.isPresent === false ? "Indisponível" : entity.active ? "Ativa" : "Inativa"} />
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-neutral-500" title={entity.schemaName + "." + entity.objectName}>{entity.schemaName}.{entity.objectName}</p>
                  <div className="mt-1 flex justify-between gap-2 text-xs text-neutral-500"><span>{entity.source}</span><span>{entity._count?.fields ?? 0} campos</span></div>
                </button>
              ))}
            </div>
          </aside>
          <main className="min-h-0 min-w-0 overflow-y-auto" aria-busy={loadingDetail && visibleId !== null}>
            {visibleId !== null && detail?.id === visibleId && !detailError ? (
              <DataDictionaryEntityEditor key={detail.id} entity={detail} entities={catalog} token={token} canMaintain={canMaintain} onReload={reloadCurrent} />
            ) : (
              <div className="flex h-full min-h-64 items-center justify-center rounded-xl border border-dashed border-neutral-300 p-8 text-center dark:border-neutral-700">
                <p className="text-sm" role={detailError ? "alert" : "status"}>{visibleId === null ? "Selecione uma entidade" : detailError || "Carregando entidade..."}</p>
              </div>
            )}
          </main>
        </div>
      </div>
      <IntrospectionImportModal open={importOpen} token={token} onClose={() => setImportOpen(false)} onImported={(entityId) => {
        setImportOpen(false); setSource("ALL"); setActive("ALL"); setSearch(""); setSelectedId(entityId); setRevision((value) => value + 1);
      }} />
    </Layout>
  );
}
